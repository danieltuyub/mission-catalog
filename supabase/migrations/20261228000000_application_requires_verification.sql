-- Applying takes a profile with every verification current. Applications already sent are not touched.
-- Needs 20261223 (apply_to_project) and 20261204 (profile_verifications).

-- Whether both subjects of `profile_verifications` hold a current verification.
create function public.has_full_verification(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) = 2 from public.profile_verifications v
  where v.user_id = target and v.invalidated_at is null;
$$;

revoke all on function public.has_full_verification(uuid) from public, anon, authenticated;

-- As in 20261223, plus the verification check.
create or replace function public.apply_to_project(project uuid, message text, phone text, email text, consent boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  wanted record;
  text_ text := btrim(coalesce(apply_to_project.message, ''));
  created uuid;
begin
  if me is null or not public.has_permission('projects.apply') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if not public.has_full_verification(me) then
    raise exception 'not_verified';
  end if;
  if consent is not true then
    raise exception 'consent_required';
  end if;
  if char_length(text_) not between 1 and 1000 then
    raise exception 'invalid_message';
  end if;
  -- Serialises with a change of the project's status or of its reception.
  select p.created_by, p.status, p.accepts_applications into wanted
  from public.projects p where p.id = project for share;
  if not found then
    raise exception 'not_found';
  end if;
  if wanted.created_by = me then
    raise exception 'own_project';
  end if;
  if wanted.status <> 'open' or not wanted.accepts_applications then
    raise exception 'not_accepting';
  end if;

  begin
    insert into public.project_applications (project_id, user_id, applicant_name, message)
    values (
      project, me,
      coalesce((select btrim(p.first_name || ' ' || p.last_name) from public.profiles p where p.user_id = me), ''),
      text_
    )
    returning id into created;
  exception when unique_violation then
    raise exception 'already_applied';
  end;
  insert into public.project_application_contacts (application_id, phone, email)
  values (created, btrim(coalesce(apply_to_project.phone, '')), btrim(coalesce(apply_to_project.email, '')));
  return created;
end;
$$;
