-- A project's phone and mail are for profiles with every verification current, and for whoever edits the
-- project. Nobody reads the columns directly: `project_contact()` is the only way.
-- Needs 20261222 (accepts_applications) and 20261228 (has_full_verification).
-- A new column of `projects` has to be granted here to be readable.

revoke select on public.projects from authenticated;
grant select (id, name, responsible, description, details, started_at, country, country_code, region, status,
  accepts_applications, created_by, created_at, updated_at)
  on public.projects to authenticated;

-- `{hidden: true}` to whoever may not see it, with nothing of the contact; null when there is no such project.
create function public.project_contact(project uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.can_edit_project(p.id)
      or (public.has_permission('projects.view_detail') and public.has_full_verification((select auth.uid())))
    then jsonb_build_object('hidden', false, 'phone', p.phone, 'mail', p.mail)
    else jsonb_build_object('hidden', true)
  end
  from public.projects p where p.id = project;
$$;

revoke all on function public.project_contact(uuid) from public, anon;
grant execute on function public.project_contact(uuid) to authenticated;
