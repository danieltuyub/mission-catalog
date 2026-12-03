-- Applications to take part in a project: who may apply and review, what a reviewer reads of the applicant,
-- messages between both, and the trail. Written through the functions below only.
-- Phase 2 of docs/plans/project-applications.md. Needs 20261222 (accepts_applications).

insert into public.permissions (key, name_es, name_en, description_es, description_en) values
  ('projects.apply', 'Postular a proyectos', 'Apply to projects', 'Pedir participar en un proyecto.', 'Ask to take part in a project.');
insert into public.role_permissions (role, permission) values ('subscriber', 'projects.apply');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.project_applications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Their name when applying: it stays readable after the access to the profile ends.
  applicant_name text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  decision_note text not null default '' check (char_length(decision_note) <= 1000),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  decision_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index project_applications_active_idx
  on public.project_applications (project_id, user_id) where status in ('pending', 'approved');
create index project_applications_project_idx on public.project_applications (project_id, created_at desc);
create index project_applications_user_idx on public.project_applications (user_id, created_at desc);
create index project_applications_status_idx on public.project_applications (status, created_at);

-- Apart from the application: row level security cannot hide columns.
create table public.project_application_contacts (
  application_id uuid primary key references public.project_applications (id) on delete cascade,
  phone text not null default '' check (char_length(phone) <= 40),
  email text not null default '' check (char_length(email) <= 200)
);

-- The history of one application, appended by a trigger.
create table public.project_application_events (
  id bigint generated always as identity primary key,
  application_id uuid not null references public.project_applications (id) on delete cascade,
  -- No foreign key: the history outlives the reviewer's account.
  actor_id uuid,
  actor_name text not null default '',
  from_status text,
  to_status text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index project_application_events_idx on public.project_application_events (application_id, id);

-- ---------------------------------------------------------------------------
-- Questions
-- ---------------------------------------------------------------------------
-- Whoever edits the project, except over their own application.
create function public.can_review_application(project uuid, applicant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(applicant <> (select auth.uid()), false) and public.can_edit_project(project);
$$;

-- An application of `target` that waits or was approved, in a project the caller reviews.
create function public.reviews_application_of(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_applications a
    where a.user_id = target and a.status in ('pending', 'approved')
      and public.can_review_application(a.project_id, a.user_id)
  );
$$;

-- Computed column for the review queue and its counters (as `in_my_review_reach`).
create function public.in_my_application_reach(a public.project_applications)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_review_application(a.project_id, a.user_id);
$$;

-- ---------------------------------------------------------------------------
-- Reading a profile: reviewers of an application read the sheet, not the map pin
-- ---------------------------------------------------------------------------
-- What `can_read_profile` answered until now: through one's own account, a profile permission or a pin review.
create function public.can_read_profile_by_role(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(target = (select auth.uid()), false)
    or public.has_profile_access()
    or public.has_permission_on_profile('profiles.read_all', target)
    or public.has_permission_on_profile('profiles.verify', target)
    or public.has_permission_on_profile('profiles.edit_any', target)
    or public.has_permission_on_profile('profiles.authorize_pin', target)
    or public.reviews_profile_pin_of(target);
$$;

create or replace function public.can_read_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_read_profile_by_role(target) or public.reviews_application_of(target);
$$;

-- As in 20261205, but the pin stays out of an application reviewer's reach.
create or replace function public.profile_pin_state(target uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  authorized boolean;
begin
  if not public.can_read_profile_by_role(target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  authorized := exists (select 1 from public.pins where profile_user_id = target);
  return jsonb_build_object('authorized', authorized, 'visible', authorized and public.profile_pin_visible(target));
end;
$$;

-- ---------------------------------------------------------------------------
-- Access
-- ---------------------------------------------------------------------------
alter table public.project_applications enable row level security;
alter table public.project_application_contacts enable row level security;
alter table public.project_application_events enable row level security;
revoke all on public.project_applications, public.project_application_contacts, public.project_application_events
  from anon, authenticated;
grant select on public.project_applications, public.project_application_contacts, public.project_application_events
  to authenticated;
grant all on public.project_applications, public.project_application_contacts, public.project_application_events
  to service_role;

create policy "project_applications: read" on public.project_applications
  for select to authenticated
  using (user_id = (select auth.uid()) or public.can_edit_project(project_id));

-- Reviewers lose the contact once the application is rejected or withdrawn.
create policy "project_application_contacts: read" on public.project_application_contacts
  for select to authenticated
  using (
    exists (
      select 1 from public.project_applications a
      where a.id = application_id
        and (a.user_id = (select auth.uid()) or (a.status in ('pending', 'approved') and public.can_edit_project(a.project_id)))
    )
  );

create policy "project_application_events: read" on public.project_application_events
  for select to authenticated
  using (
    exists (
      select 1 from public.project_applications a
      where a.id = application_id and public.can_edit_project(a.project_id)
    )
  );

-- ---------------------------------------------------------------------------
-- History and audit: every change of status, from one place
-- ---------------------------------------------------------------------------
create function public.record_project_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was text := case when tg_op = 'UPDATE' then old.status end;
  said text := case when new.status in ('approved', 'rejected') then new.decision_note else '' end;
begin
  insert into public.project_application_events (application_id, actor_id, actor_name, from_status, to_status, note)
  values (
    new.id,
    (select auth.uid()),
    coalesce(
      (select btrim(p.first_name || ' ' || p.last_name) from public.profiles p where p.user_id = (select auth.uid())), ''
    ),
    was, new.status, said
  );
  -- The message and the contact stay out of the trail.
  perform public.audit_write(
    'project_application.' || case new.status when 'pending' then 'created' else new.status end,
    'project_application', new.id::text,
    (select p.name from public.projects p where p.id = new.project_id),
    case when was is not null then jsonb_build_object('status', was) end,
    jsonb_strip_nulls(jsonb_build_object('status', new.status, 'requested_by', new.user_id, 'note', nullif(said, '')))
  );
  return null;
end;
$$;

create trigger project_applications_created
  after insert on public.project_applications
  for each row execute function public.record_project_application();
create trigger project_applications_status
  after update on public.project_applications
  for each row when (old.status is distinct from new.status)
  execute function public.record_project_application();

-- ---------------------------------------------------------------------------
-- Writing
-- ---------------------------------------------------------------------------
create function public.apply_to_project(project uuid, message text, phone text, email text, consent boolean)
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

-- By its owner, while it waits or once approved.
create function public.withdraw_application(application uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  held text;
begin
  select a.status into held from public.project_applications a
  where a.id = application and a.user_id = me for update;
  if not found then
    raise exception 'not_found';
  end if;
  if public.is_banned(me) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if held not in ('pending', 'approved') then
    raise exception 'not_active';
  end if;
  update public.project_applications a
  set status = 'withdrawn', decision_seen_at = now(), updated_at = now()
  where a.id = application;
end;
$$;

-- Approves or rejects, also reverting an earlier decision. `expected_status` is what the reviewer was looking at.
create function public.review_application(application uuid, approve boolean, note text, expected_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.project_applications;
  said text := btrim(coalesce(note, ''));
  decided text := case when approve then 'approved' else 'rejected' end;
begin
  select * into a from public.project_applications x where x.id = application for update;
  -- Someone who may not review learns nothing, not even that it exists.
  if not found or not public.can_review_application(a.project_id, a.user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if approve is null then
    raise exception 'invalid_decision';
  end if;
  if a.status is distinct from expected_status then
    raise exception 'stale';
  end if;
  if a.status = 'withdrawn' or a.status = decided then
    raise exception 'already_reviewed';
  end if;
  if not approve and said = '' then
    raise exception 'note_required';
  end if;

  begin
    update public.project_applications x
    set status = decided, decision_note = said, reviewed_by = (select auth.uid()), reviewed_at = now(),
        decision_seen_at = null, updated_at = now()
    where x.id = application;
  exception when unique_violation then
    -- Reverting a rejection of someone who has applied again.
    raise exception 'already_applied';
  end;
end;
$$;

-- The applicant has seen the decisions on their applications.
create function public.mark_applications_seen()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.project_applications a
  set decision_seen_at = now()
  where a.user_id = (select auth.uid()) and a.status in ('approved', 'rejected') and a.decision_seen_at is null;
$$;

-- ---------------------------------------------------------------------------
-- Messages: a reviewer and an applicant, whatever their roles
-- ---------------------------------------------------------------------------
-- The caller writes to `other` about this project: as reviewer of their active application, or answering what
-- `other` wrote about it, when one of the two has applied. Not through `conversations`: the thread is opened
-- before the policy is asked.
create function public.can_message_application(project uuid, other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_applications a
    where a.project_id = project and a.user_id = other and a.status in ('pending', 'approved')
      and public.can_review_application(a.project_id, a.user_id)
  )
  or (
    exists (
      select 1 from public.project_applications a
      where a.project_id = project and a.user_id in (other, (select auth.uid()))
    )
    and exists (
      select 1 from public.messages m
      where m.project_id = project and m.pin_id is null and m.sender_id = other and m.recipient_id = (select auth.uid())
    )
  );
$$;

drop policy "messages: send" on public.messages;
create policy "messages: send" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and (select public.has_permission('messages.send'))
    and (
      (pin_id is null and (public.is_creator(recipient_id) or public.is_creator(sender_id)))
      or (
        pin_id is not null
        and project_id is null
        and (public.is_pin_contact(pin_id, recipient_id) or public.is_pin_contact(pin_id, sender_id))
      )
      or (pin_id is null and project_id is not null and public.can_message_application(project_id, recipient_id))
    )
  );

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function
  public.can_review_application(uuid, uuid),
  public.reviews_application_of(uuid),
  public.in_my_application_reach(public.project_applications),
  public.can_read_profile_by_role(uuid),
  public.record_project_application(),
  public.apply_to_project(uuid, text, text, text, boolean),
  public.withdraw_application(uuid),
  public.review_application(uuid, boolean, text, text),
  public.mark_applications_seen(),
  public.can_message_application(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  -- Asked by the policies above, which run as the signed-in user.
  public.can_message_application(uuid, uuid),
  public.in_my_application_reach(public.project_applications),
  public.can_read_profile_by_role(uuid),
  public.apply_to_project(uuid, text, text, text, boolean),
  public.withdraw_application(uuid),
  public.review_application(uuid, boolean, text, text),
  public.mark_applications_seen()
to authenticated;
