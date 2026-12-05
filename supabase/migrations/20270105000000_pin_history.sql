-- History of one pin, read from the audit trail by whoever manages it, and its creation recorded too.
-- Needs 20261206 (profile audit) and 20270104 (pin status).

create function public.audit_pin_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  entity text := case when new.profile_user_id is null then 'pin' else 'profile_pin' end;
begin
  perform public.audit_write(
    entity || '.created', entity, new.id::text, new.title, null,
    jsonb_build_object('title', new.title, 'country', new.country, 'region', new.region, 'city', new.city)
  );
  return null;
end;
$$;

create trigger pins_audit_created
  after insert on public.pins
  for each row execute function public.audit_pin_created();

-- Everything recorded about a pin and the requests for it (a profile's pin: the requests of that profile).
-- Read by who manages pins where it is; otherwise by who reads that part of the trail anyway.
-- The exact place only for who may know it: for anyone else its values read `hidden`.
create function public.pin_history(p_pin uuid)
returns table (
  id bigint, created_at timestamptz, actor_id uuid, actor_email text,
  action text, entity_type text, before jsonb, after jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  target record;
  manages boolean;
  places boolean;
  masked jsonb := '{"exact_lat": "hidden", "exact_lng": "hidden"}';
begin
  select p.country_code, p.profile_user_id into target from public.pins p where p.id = p_pin;
  if not found then
    raise exception 'not_found';
  end if;
  manages := public.has_permission_in('pins.write', target.country_code);
  if not (
    manages
    or public.has_permission(case when target.profile_user_id is null then 'users.manage' else 'profiles.audit_read' end)
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  places := manages
    or (target.profile_user_id is not null and public.has_permission_in('profiles.authorize_pin', target.country_code));

  return query
  select a.id, a.created_at, a.actor_id, a.actor_email, a.action, a.entity_type,
    case when places or not coalesce(a.before ?| array['exact_lat', 'exact_lng'], false) then a.before else a.before || masked end,
    case when places or not coalesce(a.after ?| array['exact_lat', 'exact_lng'], false) then a.after else a.after || masked end
  from public.audit_log a
  where (a.entity_type in ('pin', 'profile_pin') and a.entity_id = p_pin::text)
    or (
      a.entity_type in ('pin_request', 'pin_edit_request', 'profile_pin_request')
      and a.entity_id in (
        select r.id::text from public.pin_requests r
        where r.pin_id = p_pin or r.profile_user_id = target.profile_user_id
      )
    )
  order by a.created_at desc, a.id desc;
end;
$$;

revoke all on function public.pin_history(uuid) from public, anon;
grant execute on function public.pin_history(uuid) to authenticated;
