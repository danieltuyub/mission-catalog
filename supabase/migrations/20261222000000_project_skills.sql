-- What a project looks for: skills from the catalogs, and whether it takes applications.
-- Phase 1 of docs/plans/project-applications.md. Needs 20261211 (skill areas) and 20261217 (can_edit_project).

alter table public.projects add column accepts_applications boolean not null default false;

create table public.project_skills (
  project_id uuid not null references public.projects (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete restrict,
  primary key (project_id, skill_id)
);

create index project_skills_skill_idx on public.project_skills (skill_id);

alter table public.project_skills enable row level security;
revoke all on public.project_skills from anon, authenticated;
grant select on public.project_skills to authenticated;
grant all on public.project_skills to service_role;

create policy "project_skills: read" on public.project_skills for select to authenticated using (true);

-- Replaces the project's skills, of both categories. Whoever edits the project, or its creator while it is
-- being created (as "projects: undo own empty new project").
create function public.set_project_skills(target uuid, ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted uuid[] := coalesce(ids, '{}'::uuid[]);
  label text;
  held jsonb;
  now_held jsonb;
begin
  if not (
    public.can_edit_project(target)
    or (
      public.has_permission('projects.create')
      and exists (
        select 1 from public.projects p
        where p.id = target and p.created_by = (select auth.uid()) and p.created_at > now() - interval '5 minutes'
      )
    )
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Serialises two saves of the same project.
  select p.name into label from public.projects p where p.id = target for update;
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
        and (
          (s.active and a.active is not false)
          or exists (select 1 from public.project_skills ps where ps.project_id = target and ps.skill_id = s.id)
        )
    )
  ) then
    raise exception 'invalid_skill';
  end if;

  select coalesce(jsonb_agg(s.name_es order by s.name_es), '[]'::jsonb) into held
  from public.project_skills ps join public.skills s on s.id = ps.skill_id
  where ps.project_id = target;

  delete from public.project_skills ps where ps.project_id = target and ps.skill_id <> all (wanted);
  insert into public.project_skills (project_id, skill_id)
  select distinct target, w.id from unnest(wanted) as w (id)
  on conflict do nothing;

  select coalesce(jsonb_agg(s.name_es order by s.name_es), '[]'::jsonb) into now_held
  from public.project_skills ps join public.skills s on s.id = ps.skill_id
  where ps.project_id = target;

  if held is distinct from now_held then
    perform public.audit_write(
      'project.skills_changed', 'project', target::text, label,
      jsonb_build_object('skills', held), jsonb_build_object('skills', now_held)
    );
  end if;
end;
$$;

revoke all on function public.set_project_skills(uuid, uuid[]) from public, anon;
grant execute on function public.set_project_skills(uuid, uuid[]) to authenticated;
