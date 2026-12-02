-- Where each user took a training. Optional free text. Needs 20261214.
alter table public.user_trainings
  add column place text check (char_length(place) between 1 and 100);

-- Like `set_user_trainings(target, ids, years)`, which stays (and keeps the places) for the app already
-- deployed. `places` maps a training id to its place; an id without one is left with none.
create function public.set_user_trainings(target uuid, ids uuid[], years jsonb, places jsonb)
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
  -- Year and place at once, so the change is recorded once.
  update public.user_trainings ut
  set year = (years ->> ut.training_id::text)::smallint,
      place = nullif(btrim(places ->> ut.training_id::text), '')
  where ut.user_id = target
    and (ut.year, ut.place) is distinct from (
      (years ->> ut.training_id::text)::smallint,
      nullif(btrim(places ->> ut.training_id::text), '')
    );
end;
$$;

revoke all on function public.set_user_trainings(uuid, uuid[], jsonb, jsonb) from public, anon;
grant execute on function public.set_user_trainings(uuid, uuid[], jsonb, jsonb) to authenticated;

create or replace function public.audit_training_year()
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
    jsonb_build_object('name', name_, 'year', old.year, 'place', old.place),
    jsonb_build_object('name', name_, 'year', new.year, 'place', new.place)
  );
  return null;
end;
$$;

drop trigger user_trainings_year_audit on public.user_trainings;
create trigger user_trainings_year_audit
  after update of year, place on public.user_trainings
  for each row when ((old.year, old.place) is distinct from (new.year, new.place))
  execute function public.audit_training_year();
