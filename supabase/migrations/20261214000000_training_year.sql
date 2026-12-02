-- The year each user took a training. Optional: what was saved before has none. Needs 20261204 and 20261206.
alter table public.user_trainings
  add column year smallint check (year between 1950 and 2100);

-- Like `set_user_trainings(target, ids)`, which stays (and keeps the years) for the app already deployed.
-- `years` maps a training id to its year; an id without one is left with none.
create function public.set_user_trainings(target uuid, ids uuid[], years jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Permissions, validation and the rows themselves.
  perform public.set_user_trainings(target, ids);
  if exists (
    select 1 from jsonb_each_text(coalesce(years, '{}'::jsonb)) as y
    where y.value::int > extract(year from now())
  ) then
    raise exception 'invalid_training_year';
  end if;
  update public.user_trainings ut
  set year = (years ->> ut.training_id::text)::smallint
  where ut.user_id = target
    and ut.year is distinct from (years ->> ut.training_id::text)::smallint;
end;
$$;

revoke all on function public.set_user_trainings(uuid, uuid[], jsonb) from public, anon;
grant execute on function public.set_user_trainings(uuid, uuid[], jsonb) to authenticated;

create function public.audit_training_year()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  name_ text;
begin
  select t.name into name_ from public.trainings t where t.id = new.training_id;
  perform public.audit_write(
    'profile.trainings_changed', 'profile', new.user_id::text, public.audit_user_email(new.user_id),
    jsonb_build_object('name', name_, 'year', old.year),
    jsonb_build_object('name', name_, 'year', new.year)
  );
  return null;
end;
$$;

revoke all on function public.audit_training_year() from public, anon, authenticated;

create trigger user_trainings_year_audit
  after update of year on public.user_trainings
  for each row when (old.year is distinct from new.year)
  execute function public.audit_training_year();
