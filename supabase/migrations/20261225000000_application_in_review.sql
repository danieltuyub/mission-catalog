-- A pending application can be marked as being reviewed: pending → in_review → approved | rejected. It counts as
-- active everywhere pending did (access to the sheet and the contact, messages, withdrawal, one per project).
-- Needs 20261223 (project applications).

alter table public.project_applications drop constraint project_applications_status_check;
alter table public.project_applications add constraint project_applications_status_check
  check (status in ('pending', 'in_review', 'approved', 'rejected', 'withdrawn'));

drop index public.project_applications_active_idx;
create unique index project_applications_active_idx
  on public.project_applications (project_id, user_id) where status in ('pending', 'in_review', 'approved');

create or replace function public.reviews_application_of(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_applications a
    where a.user_id = target and a.status in ('pending', 'in_review', 'approved')
      and public.can_review_application(a.project_id, a.user_id)
  );
$$;

create or replace function public.can_message_application(project uuid, other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_applications a
    where a.project_id = project and a.user_id = other and a.status in ('pending', 'in_review', 'approved')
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

create or replace function public.withdraw_application(application uuid)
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
  if held not in ('pending', 'in_review', 'approved') then
    raise exception 'not_active';
  end if;
  update public.project_applications a
  set status = 'withdrawn', decision_seen_at = now(), updated_at = now()
  where a.id = application;
end;
$$;

drop policy "project_application_contacts: read" on public.project_application_contacts;
create policy "project_application_contacts: read" on public.project_application_contacts
  for select to authenticated
  using (
    exists (
      select 1 from public.project_applications a
      where a.id = application_id
        and (a.user_id = (select auth.uid()) or (a.status in ('pending', 'in_review', 'approved') and public.can_edit_project(a.project_id)))
    )
  );

-- Whoever reviews it says they are looking at it. Only from pending; there is no way back.
create function public.start_application_review(application uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.project_applications;
begin
  select * into a from public.project_applications x where x.id = application for update;
  -- Someone who may not review learns nothing, not even that it exists.
  if not found or not public.can_review_application(a.project_id, a.user_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if a.status <> 'pending' then
    raise exception 'stale';
  end if;
  update public.project_applications x set status = 'in_review', updated_at = now() where x.id = application;
end;
$$;

revoke all on function public.start_application_review(uuid) from public, anon, authenticated;
grant execute on function public.start_application_review(uuid) to authenticated;
