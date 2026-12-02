-- The directory also names whom a profile pin request is for, not only who sent it: a zone reviewer read
-- requests of people whose sheet is not (yet) in the zone, and whoever only authorizes profile pins read no
-- names at all. Needs 20261217.
create or replace function public.admin_user_directory()
returns table (
  user_id uuid,
  first_name text,
  last_name text,
  email text,
  creates_projects boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  manages boolean := public.has_permission('users.manage');
  -- Holding a panel permission everywhere shows everyone; in zones, only who has to do with them.
  everywhere boolean := public.has_permission('users.manage')
    or public.has_permission('pins.write')
    or public.has_permission('pins.approve')
    or public.has_permission('projects.update_any')
    or public.has_permission('projects.delete_any')
    or public.has_permission('messages.moderate')
    or public.has_permission('profiles.audit_read');
begin
  if not (
    everywhere
    or public.has_permission_anywhere('pins.write')
    or public.has_permission_anywhere('pins.approve')
    or public.has_permission_anywhere('projects.update_any')
    or public.has_permission_anywhere('projects.delete_any')
    or public.has_permission_anywhere('profiles.authorize_pin')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    coalesce(p.first_name, ''),
    coalesce(p.last_name, ''),
    case when manages then u.email::text end,
    public.is_creator(u.id)
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  where everywhere
    -- Their sheet is in the zone.
    or public.has_permission_on_profile('pins.write', u.id)
    or public.has_permission_on_profile('pins.approve', u.id)
    or public.has_permission_on_profile('projects.update_any', u.id)
    or public.has_permission_on_profile('projects.delete_any', u.id)
    -- They sent a request the caller sees, or it is for their profile.
    or exists (
      select 1 from public.pin_requests r
      where u.id in (r.requested_by, r.profile_user_id)
        and public.reaches_pin_request(r.pin_id, r.profile_user_id, r.country_code)
    )
    -- Contact of a pin, or creator of a project, of the zone.
    or exists (
      select 1 from public.pin_contacts c join public.pins x on x.id = c.pin_id
      where c.user_id = u.id and public.has_permission_in('pins.write', x.country_code)
    )
    or exists (
      select 1 from public.projects j
      where j.created_by = u.id
        and (
          public.has_permission_in('projects.update_any', j.country_code)
          or public.has_permission_in('projects.delete_any', j.country_code)
        )
    )
  order by u.created_at desc;
end;
$$;
