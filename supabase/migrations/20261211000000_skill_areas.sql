-- Areas group the `manual` skills ("professions and trades" in the app): Health, Construction...
-- Two levels only; spiritual skills have none. Needs 20261204 (skills) and 20261206 (audit).

create table public.skill_areas (
  id uuid primary key default gen_random_uuid(),
  name_es text not null check (char_length(btrim(name_es)) between 1 and 100),
  name_en text not null check (char_length(btrim(name_en)) between 1 and 100),
  active boolean not null default true,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create unique index skill_areas_name_idx on public.skill_areas (lower(btrim(name_es)));

alter table public.skill_areas enable row level security;
revoke all on public.skill_areas from anon, authenticated;
grant select, insert, update, delete on public.skill_areas to authenticated;
grant all on public.skill_areas to service_role;

create policy "skill_areas: read" on public.skill_areas for select to authenticated using (true);
create policy "skill_areas: insert" on public.skill_areas
  for insert to authenticated with check ((select public.has_permission('catalogs.manage')));
create policy "skill_areas: update" on public.skill_areas
  for update to authenticated
  using ((select public.has_permission('catalogs.manage')))
  with check ((select public.has_permission('catalogs.manage')));
create policy "skill_areas: delete" on public.skill_areas
  for delete to authenticated using ((select public.has_permission('catalogs.manage')));

alter table public.skills add column area_id uuid references public.skill_areas (id) on delete restrict;
create index skills_area_idx on public.skills (area_id);

-- The seeded skills go to Construction; any other manual one, to "Other", to be sorted out in Catalogs.
insert into public.skill_areas (name_es, name_en, position) values ('Construcción', 'Construction', 1);

update public.skills
set area_id = (select id from public.skill_areas where name_en = 'Construction')
where category = 'manual' and name_en in ('Electrician', 'Plumbing', 'Carpentry');

insert into public.skill_areas (name_es, name_en, position)
select 'Otros', 'Other', 2
where exists (select 1 from public.skills where category = 'manual' and area_id is null);

update public.skills
set area_id = (select id from public.skill_areas where name_en = 'Other')
where category = 'manual' and area_id is null;

alter table public.skills
  add constraint skills_area_check check ((category = 'manual') = (area_id is not null));

create trigger skill_areas_audit
  after insert or update or delete on public.skill_areas
  for each row execute function public.audit_table_change('skill_area', 'name_es');

-- As in 20261204, and a skill of an inactive area cannot be added either. `create or replace` keeps the grants.
create or replace function public.set_user_skills(target uuid, category text, ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted uuid[] := coalesce(ids, '{}'::uuid[]);
begin
  if not public.can_edit_profile(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if set_user_skills.category is null or set_user_skills.category not in ('manual', 'spiritual') then
    raise exception 'invalid_category';
  end if;
  -- Serialises with other saves and with a verification of the same profile.
  perform 1 from public.profile_details d where d.user_id = target for update;
  if not found then
    raise exception 'not_found';
  end if;
  -- An inactive skill, or one of an inactive area, can be kept, never added.
  if exists (
    select 1 from unnest(wanted) as w (id)
    where not exists (
      select 1 from public.skills s
      left join public.skill_areas a on a.id = s.area_id
      where s.id = w.id
        and s.category = set_user_skills.category
        and (
          (s.active and a.active is not false)
          or exists (select 1 from public.user_skills us where us.user_id = target and us.skill_id = s.id)
        )
    )
  ) then
    raise exception 'invalid_skill';
  end if;

  delete from public.user_skills us
  using public.skills s
  where us.user_id = target and us.skill_id = s.id
    and s.category = set_user_skills.category
    and us.skill_id <> all (wanted);

  insert into public.user_skills (user_id, skill_id)
  select distinct target, w.id from unnest(wanted) as w (id)
  on conflict do nothing;
end;
$$;
