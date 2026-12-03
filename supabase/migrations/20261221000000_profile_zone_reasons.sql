-- Why a profile falls to whoever verifies it in zones: the country of its pin or, without one, of its home.
-- Needs 20261217.
create function public.profile_zone_reasons(ids uuid[])
returns table (user_id uuid, by_pin boolean, country_code text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    exists (select 1 from public.pins p where p.profile_user_id = i.id),
    public.profile_country(i.id)
  from unnest(ids) as i (id)
  where public.has_permission_on_profile('profiles.verify', i.id);
$$;

revoke all on function public.profile_zone_reasons(uuid[]) from public, anon;
grant execute on function public.profile_zone_reasons(uuid[]) to authenticated;
