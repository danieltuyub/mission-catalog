-- What the app needs to offer zones: the caller's reach, the country of what it lists, and queues filtered by
-- it. Phase 4 of docs/plans/zone-admins.md. Needs 20261217.

-- `permissions` stays what is held everywhere; `zones` adds, per permission, the countries where it is held.
create or replace function public.my_permissions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'roles',
    coalesce(
      (select jsonb_agg(role order by role) from public.user_roles where user_id = (select auth.uid())),
      '[]'::jsonb
    ),
    'permissions',
    coalesce(
      case
        when exists (
          select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'admin'
        ) then '["*"]'::jsonb
      end,
      (
        select coalesce(jsonb_agg(distinct rp.permission), '[]'::jsonb)
        from public.user_roles ur
        join public.role_permissions rp on rp.role = ur.role
        where ur.user_id = (select auth.uid())
          and not exists (select 1 from public.roles r where r.id = ur.role and r.requires_zone)
          and not exists (
            select 1 from public.user_role_zones z where z.user_id = ur.user_id and z.role = ur.role
          )
      )
    ),
    'zones',
    coalesce(
      (
        select jsonb_object_agg(reach.permission, reach.countries)
        from (
          select rp.permission, jsonb_agg(distinct zc.country_code) as countries
          from public.user_role_zones urz
          join public.zones z on z.id = urz.zone_id and z.active
          join public.zone_countries zc on zc.zone_id = z.id
          join public.role_permissions rp on rp.role = urz.role
          join public.permissions pm on pm.key = rp.permission and pm.scopable
          where urz.user_id = (select auth.uid())
            and not exists (
              select 1 from auth.users u where u.id = urz.user_id and u.banned_until > now()
            )
          group by rp.permission
        ) as reach
      ),
      '{}'::jsonb
    )
  );
$$;

-- The code of a country is as public as its name.
grant select (country_code) on public.pins to anon, authenticated;
grant select (country_code) on public.projects to anon;

-- Computed column of `pin_requests`: what waits in the caller's queues (reading also covers one's own).
create function public.in_my_review_reach(r public.pin_requests)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.reaches_pin_request(r.pin_id, r.profile_user_id, r.country_code);
$$;

-- Of these profiles, the ones the caller may verify (reading a sheet does not imply it).
create function public.profiles_i_verify(ids uuid[])
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select i.id from unnest(ids) as i (id) where public.has_permission_on_profile('profiles.verify', i.id);
$$;

revoke all on function public.in_my_review_reach(public.pin_requests), public.profiles_i_verify(uuid[]) from public, anon;
grant execute on function public.in_my_review_reach(public.pin_requests), public.profiles_i_verify(uuid[]) to authenticated;
