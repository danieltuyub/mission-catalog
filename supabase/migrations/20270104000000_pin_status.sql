-- Whether who a pin speaks for is available, paused or unavailable. Everyone reads it; who answers for the pin
-- or manages it changes it. Changes are audited by the triggers of `pins`. Needs 20270103 (hidden pins).

alter table public.pins
  add column status text not null default 'available' check (status in ('available', 'paused', 'unavailable'));
grant select (status) on public.pins to anon, authenticated;

-- For its contact (or the person of a profile pin) and for `pins.write`.
create function public.set_pin_status(p_pin uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  target record;
begin
  select p.country_code, p.profile_user_id into target from public.pins p where p.id = p_pin for update;
  if not found then
    raise exception 'not_found';
  end if;
  if me is null or not (
    public.has_permission_in('pins.write', target.country_code)
    or (not public.is_banned(me) and (coalesce(target.profile_user_id = me, false) or public.is_pin_contact(p_pin, me)))
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update public.pins set status = p_status where id = p_pin;
end;
$$;

revoke all on function public.set_pin_status(uuid, text) from public, anon;
grant execute on function public.set_pin_status(uuid, text) to authenticated;

-- As before, and an unavailable pin opens no new conversation.
CREATE OR REPLACE FUNCTION public.messages_before_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  a uuid;
  b uuid;
  conv uuid;
begin
  new.sender_id := auth.uid();
  if new.recipient_id is null and new.pin_id is not null then
    -- Written from a pin: it goes to its contact (null when there is none, so the insert fails).
    select user_id into new.recipient_id from public.pin_contacts where pin_id = new.pin_id;
  elsif new.recipient_id is null and new.project_id is not null then
    -- Written from a project page: it goes to whoever created that project.
    select created_by into new.recipient_id from public.projects where id = new.project_id;
  end if;
  select btrim(first_name || ' ' || last_name) into new.sender_name
  from public.profiles where user_id = new.sender_id;
  new.sender_name := coalesce(new.sender_name, '');

  if new.sender_id is not null and new.recipient_id is not null and new.sender_id <> new.recipient_id then
    a := least(new.sender_id, new.recipient_id);
    b := greatest(new.sender_id, new.recipient_id);
    -- Two simultaneous first messages of a pair must not open two conversations.
    perform pg_advisory_xact_lock(
      hashtextextended(a::text || b::text || coalesce(new.project_id::text, '') || coalesce(new.pin_id::text, ''), 0)
    );

    select id into conv
    from public.conversations
    where user_a = a and user_b = b
      and project_id is not distinct from new.project_id
      and pin_id is not distinct from new.pin_id
    order by created_at
    limit 1;

    if conv is null then
      if exists (
        select 1 from public.pins p
        where p.id = new.pin_id and p.profile_user_id is not null
          and not public.profile_pin_visible(p.profile_user_id)
      ) or public.pin_is_hidden(new.pin_id)
        or exists (select 1 from public.pins p where p.id = new.pin_id and p.status = 'unavailable') then
        raise exception 'pin_unavailable' using errcode = '42501';
      end if;
      insert into public.conversations (user_a, user_b, project_id, pin_id)
      values (a, b, new.project_id, new.pin_id)
      returning id into conv;
    else
      update public.conversations set last_message_at = now() where id = conv;
    end if;
    new.conversation_id := conv;
  end if;
  return new;
end;
$function$;

-- As before, plus the status (a new column of the result takes a new function).
drop function public.admin_profile_pins();
create function public.admin_profile_pins()
 RETURNS TABLE(pin_id uuid, user_id uuid, title text, description text, country text, region text, city text, languages text[], kind text, lat double precision, lng double precision, exact_lat double precision, exact_lng double precision, visible boolean, image_path text, status text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not (public.has_permission_anywhere('pins.write') or public.has_permission_anywhere('profiles.authorize_pin')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select p.id, p.profile_user_id, p.title, p.description, p.country, p.region, p.city, p.languages, p.kind,
         p.lat, p.lng, p.exact_lat, p.exact_lng, public.profile_pin_visible(p.profile_user_id), p.image_path, p.status
  from public.pins p
  where p.profile_user_id is not null
    and (
      public.has_permission_in('pins.write', p.country_code)
      or public.has_permission_in('profiles.authorize_pin', p.country_code)
      or public.reviews_profile_pin_of(p.profile_user_id)
    )
  order by p.created_at desc;
end;
$function$;

revoke all on function public.admin_profile_pins() from public, anon;
grant execute on function public.admin_profile_pins() to authenticated;
