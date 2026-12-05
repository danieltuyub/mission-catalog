-- Hiding a pin: an administrative decision (`pins.hide`), apart from the person's own "show me on the map".
-- A hidden pin leaves the map and opens no new conversation. Needs 20261216 (zones) and 20261205 (profile pins).

insert into public.permissions (key, name_es, name_en, description_es, description_en, scopable) values
  ('pins.hide', 'Ocultar pines', 'Hide pins', 'Ocultar un pin del mapa y volver a mostrarlo.', 'Hide a pin from the map and show it again.', true);
insert into public.role_permissions (role, permission) values ('zone_admin', 'pins.hide');

-- Apart from the pin: the reason is not for everyone, and row level security cannot hide columns.
create table public.pin_hidden (
  pin_id uuid primary key references public.pins (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  hidden_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz not null default now()
);

create function public.pin_is_hidden(p_pin uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.pin_hidden h where h.pin_id = p_pin);
$$;

-- Who is told that a pin is hidden, and why: whoever manages it and whoever it belongs to.
create function public.reads_hidden_pin(p_pin uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pins p
    where p.id = p_pin and (
      public.has_permission_in('pins.hide', p.country_code)
      or public.has_permission_in('pins.write', p.country_code)
      or p.profile_user_id = (select auth.uid())
      or p.created_by = (select auth.uid())
      or public.is_pin_contact(p.id, (select auth.uid()))
    )
  );
$$;

revoke all on function public.pin_is_hidden(uuid), public.reads_hidden_pin(uuid) from public;
grant execute on function public.pin_is_hidden(uuid), public.reads_hidden_pin(uuid) to anon, authenticated;

alter table public.pin_hidden enable row level security;
revoke all on public.pin_hidden from anon, authenticated;
-- Guests may name the table when they read pins; no policy gives them a row.
grant select on public.pin_hidden to anon, authenticated;
grant all on public.pin_hidden to service_role;

create policy "pin_hidden: read" on public.pin_hidden
  for select to authenticated
  using (public.reads_hidden_pin(pin_id));

drop policy "public read" on public.pins;
create policy "public read" on public.pins
  for select to anon, authenticated
  using (not public.pin_is_hidden(id) and (profile_user_id is null or public.profile_pin_visible(profile_user_id)));
-- Whoever manages a hidden pin keeps reading (and so editing and deleting) it; the map leaves it out.
create policy "pins: managers read hidden" on public.pins
  for select to authenticated
  using (
    public.pin_is_hidden(id)
    and (public.has_permission_in('pins.hide', country_code) or public.has_permission_in('pins.write', country_code))
  );

-- Hides (with a reason) or shows a pin again. The only way to write `pin_hidden`.
create function public.set_pin_hidden(p_pin uuid, p_hidden boolean, p_reason text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target record;
  said text := btrim(coalesce(p_reason, ''));
  changed int;
begin
  select p.title, p.country_code into target from public.pins p where p.id = p_pin for update;
  if not found then
    raise exception 'not_found';
  end if;
  if not public.has_permission_in('pins.hide', target.country_code) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_hidden then
    if char_length(said) not between 1 and 500 then
      raise exception 'invalid_reason';
    end if;
    insert into public.pin_hidden (pin_id, reason, hidden_by) values (p_pin, said, (select auth.uid()))
    on conflict (pin_id) do nothing;
  else
    delete from public.pin_hidden where pin_id = p_pin;
  end if;
  get diagnostics changed = row_count;
  if changed > 0 then
    perform public.audit_write(
      case when p_hidden then 'pin.hidden' else 'pin.unhidden' end, 'pin', p_pin::text, target.title,
      null, case when p_hidden then jsonb_build_object('reason', said) end
    );
  end if;
end;
$$;

revoke all on function public.set_pin_hidden(uuid, boolean, text) from public, anon;
grant execute on function public.set_pin_hidden(uuid, boolean, text) to authenticated;

-- As before, and a hidden pin opens no new conversation.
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
      ) or public.pin_is_hidden(new.pin_id) then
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

-- As before, plus whether the pin was hidden.
CREATE OR REPLACE FUNCTION public.profile_pin_state(target uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  authorized boolean;
begin
  if not public.can_read_profile_by_role(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  authorized := exists (select 1 from public.pins where profile_user_id = target);
  return jsonb_build_object('authorized', authorized, 'visible', authorized and public.profile_pin_visible(target),
    'hidden', exists (select 1 from public.pins p where p.profile_user_id = target and public.pin_is_hidden(p.id)));
end;
$function$;

-- As before, and nothing about a hidden pin.
CREATE OR REPLACE FUNCTION public.pin_spiritual_skills(p_pin uuid)
 RETURNS TABLE(name_es text, name_en text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select s.name_es, s.name_en
  from public.pins p
  join public.profile_verifications v
    on v.user_id = p.profile_user_id and v.subject = 'spiritual_skills' and v.invalidated_at is null
  join public.user_skills u on u.user_id = p.profile_user_id
  join public.skills s on s.id = u.skill_id and s.category = 'spiritual'
  where p.id = p_pin and public.profile_pin_visible(p.profile_user_id) and not public.pin_is_hidden(p.id)
  order by s.position, s.name_es;
$function$;
