-- Zones enforced: the permissions that can be limited now ask about the country of what they touch.
-- What has no country takes the global permission. Moving a record to another country takes the permission in
-- both. Phase 3 of docs/plans/zone-admins.md. Needs 20261215 (countries) and 20261216 (zones).

-- ---------------------------------------------------------------------------
-- Questions
-- ---------------------------------------------------------------------------
-- Held somewhere: globally, or in some active zone. Opens a door; what is behind is still checked by country.
create function public.has_permission_anywhere(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission(p) or exists (
    select 1
    from public.user_role_zones urz
    join public.zones z on z.id = urz.zone_id and z.active
    join public.role_permissions rp on rp.role = urz.role and rp.permission = p
    join public.permissions pm on pm.key = rp.permission and pm.scopable
    where urz.user_id = (select auth.uid())
      and not exists (
        select 1 from auth.users u where u.id = urz.user_id and u.banned_until > now()
      )
  );
$$;

-- The country that decides who manages a profile: its pin's, or the home one while it has no pin.
create function public.profile_country(target uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (select 1 from public.pins p where p.profile_user_id = target)
      then (select p.country_code from public.pins p where p.profile_user_id = target)
    else (select d.home_country_code from public.profile_details d where d.user_id = target)
  end;
$$;

create function public.has_permission_on_profile(p text, target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission_in(p, public.profile_country(target));
$$;

create function public.pin_country(pin uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.country_code from public.pins p where p.id = pin;
$$;

-- Whether a request is in the caller's reach: by the country it asks for, or by the one of the pin it would
-- change. Approving takes both (see the review functions).
create function public.reaches_pin_request(pin uuid, profile uuid, country text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission_in(k.permission, reaches_pin_request.country)
    or exists (
      select 1 from public.pins p
      where (p.id = reaches_pin_request.pin or p.profile_user_id = reaches_pin_request.profile)
        and public.has_permission_in(k.permission, p.country_code)
    )
  from (
    select case when reaches_pin_request.profile is null then 'pins.approve' else 'profiles.authorize_pin' end
      as permission
  ) as k;
$$;

-- A pin of this profile waits for the caller's review: its sheet may be read meanwhile.
create function public.reviews_profile_pin_of(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pin_requests r
    where r.profile_user_id = target and r.status = 'pending'
      and public.reaches_pin_request(r.pin_id, r.profile_user_id, r.country_code)
  );
$$;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create or replace function public.can_read_profile(target uuid)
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

create or replace function public.can_edit_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(target = (select auth.uid()) and not public.is_banned(target), false)
    or (
      public.has_permission_on_profile('profiles.edit_any', target)
      and (public.is_admin() or not public.is_admin_account(target))
    );
$$;

drop policy "profiles: read by profile permissions" on public.profiles;
create policy "profiles: read by profile permissions" on public.profiles
  for select to authenticated using (public.can_read_profile(user_id));
drop policy "profile_details: read" on public.profile_details;
create policy "profile_details: read" on public.profile_details
  for select to authenticated using (public.can_read_profile(user_id));
drop policy "user_skills: read" on public.user_skills;
create policy "user_skills: read" on public.user_skills
  for select to authenticated using (public.can_read_profile(user_id));
drop policy "user_trainings: read" on public.user_trainings;
create policy "user_trainings: read" on public.user_trainings
  for select to authenticated using (public.can_read_profile(user_id));
drop policy "profile_backers: read" on public.profile_backers;
create policy "profile_backers: read" on public.profile_backers
  for select to authenticated using (public.can_read_profile(user_id));
drop policy "profile_verifications: read" on public.profile_verifications;
create policy "profile_verifications: read" on public.profile_verifications
  for select to authenticated using (public.can_read_profile(user_id));

-- Without a pin the home country decides who manages the profile: whoever else changes it needs both.
create function public.profile_details_guard_zone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and (select auth.uid()) <> new.user_id
     and new.home_country_code is distinct from old.home_country_code
     and not exists (select 1 from public.pins p where p.profile_user_id = new.user_id)
     and not public.has_permission_in('profiles.edit_any', new.home_country_code) then
    raise exception 'outside_zone' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- After `profile_details_country_code` (triggers run by name): the new code is already there.
create trigger profile_details_zone_guard
  before update of home_country, home_country_code on public.profile_details
  for each row execute function public.profile_details_guard_zone();

create or replace function public.verify_profile(target uuid, subject text, verified boolean, seen_updated_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.profile_details;
  changed_at timestamptz;
  has_content boolean;
begin
  if not public.has_permission_on_profile('profiles.verify', target) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'own_profile';
  end if;
  if verify_profile.subject is null or verify_profile.subject not in ('testimony', 'spiritual_skills') then
    raise exception 'invalid_subject';
  end if;
  -- Serialises with saves of the same profile: the copy below is what was checked.
  select * into d from public.profile_details p where p.user_id = target for update;
  if not found then
    raise exception 'not_found';
  end if;

  if verify_profile.subject = 'testimony' then
    changed_at := d.testimony_updated_at;
    has_content := d.testimony <> '';
  else
    changed_at := d.spiritual_skills_updated_at;
    has_content := exists (
      select 1 from public.user_skills us
      join public.skills s on s.id = us.skill_id
      where us.user_id = target and s.category = 'spiritual'
    );
  end if;
  if changed_at is distinct from seen_updated_at then
    raise exception 'content_changed';
  end if;
  if verified and not has_content then
    raise exception 'empty_content';
  end if;

  perform public.invalidate_verification(target, verify_profile.subject);
  if verified then
    insert into public.profile_verifications (user_id, subject, verified_by, content)
    values (target, verify_profile.subject, (select auth.uid()), public.profile_verified_content(target, verify_profile.subject));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pin requests
-- ---------------------------------------------------------------------------
drop policy "pin_requests: read" on public.pin_requests;
create policy "pin_requests: read" on public.pin_requests
  for select to authenticated
  using (
    requested_by = (select auth.uid())
    or profile_user_id = (select auth.uid())
    or public.reaches_pin_request(pin_id, profile_user_id, country_code)
  );

drop policy "pin_requests: review" on public.pin_requests;
create policy "pin_requests: review" on public.pin_requests
  for update to authenticated
  using (profile_user_id is null and pin_id is null and public.has_permission_in('pins.approve', country_code))
  with check (profile_user_id is null and pin_id is null and public.has_permission_in('pins.approve', country_code));

create or replace function public.review_pin_edit(
  request_id uuid,
  approve boolean,
  seen_at timestamptz,
  p_country text default null,
  p_region text default null,
  p_city text default null,
  p_kind text default null,
  p_languages text[] default null,
  p_photo text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.pin_requests;
  old_photo text;
  new_photo text;
  change_photo boolean;
begin
  if not public.has_permission_anywhere('pins.approve') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into req from public.pin_requests r
  where r.id = request_id and r.pin_id is not null
  for update;
  if not found then
    raise exception 'not_found';
  end if;
  if not public.reaches_pin_request(req.pin_id, null, req.country_code) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if req.status <> 'pending' then
    raise exception 'already_reviewed';
  end if;
  if req.created_at is distinct from seen_at then
    raise exception 'content_changed';
  end if;

  if approve then
    change_photo := req.image_path is not null or req.remove_image;
    if req.image_path is not null then
      -- Only the root of the public bucket: `profile/` is for profile pins.
      if p_photo is null or p_photo !~ '^[^/]+$' then
        raise exception 'photo_required';
      end if;
      new_photo := p_photo;
    end if;

    select p.image_path into old_photo from public.pins p where p.id = req.pin_id for update;
    if not found then
      raise exception 'not_found';
    end if;
    -- Where the pin is and where it ends up.
    if not (
      public.has_permission_in('pins.approve', public.pin_country(req.pin_id))
      and public.has_permission_in('pins.approve', public.country_code_for(coalesce(p_country, req.country)))
    ) then
      raise exception 'outside_zone' using errcode = '42501';
    end if;

    update public.pins
    set title = req.title,
        description = req.description,
        country = coalesce(p_country, req.country),
        region = coalesce(p_region, req.region),
        city = coalesce(p_city, req.city),
        kind = coalesce(p_kind, req.kind),
        languages = coalesce(p_languages, req.languages),
        image_path = case when change_photo then new_photo else image_path end
    where id = req.pin_id;
  end if;

  update public.pin_requests set status = case when approve then 'approved' else 'rejected' end where id = request_id;
  return case when approve and change_photo and old_photo is distinct from new_photo then old_photo end;
end;
$$;

create or replace function public.review_profile_pin(
  request_id uuid,
  approve boolean,
  seen_at timestamptz,
  photo text default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.pin_requests;
  name_ text;
  text_ text;
  household_ text;
  pin uuid;
  previous text;
  published text;
begin
  if not public.has_permission_anywhere('profiles.authorize_pin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into req from public.pin_requests r
  where r.id = request_id and r.profile_user_id is not null
  for update;
  if not found then
    raise exception 'not_found';
  end if;
  if not public.reaches_pin_request(null, req.profile_user_id, req.country_code) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if req.status <> 'pending' then
    raise exception 'already_reviewed';
  end if;
  if req.profile_user_id = (select auth.uid()) and not public.is_admin() then
    raise exception 'own_pin';
  end if;
  if req.created_at is distinct from seen_at then
    raise exception 'content_changed';
  end if;

  if approve then
    -- Where the pin ends up and, when there is one already, where it is.
    if not (
      public.has_permission_in('profiles.authorize_pin', req.country_code)
      and (
        not exists (select 1 from public.pins p where p.profile_user_id = req.profile_user_id)
        or public.has_permission_on_profile('profiles.authorize_pin', req.profile_user_id)
      )
    ) then
      raise exception 'outside_zone' using errcode = '42501';
    end if;
    if req.image_path is not null then
      if review_profile_pin.photo is null or review_profile_pin.photo !~ '^profile/[^/]+$' then
        raise exception 'photo_required';
      end if;
      published := review_profile_pin.photo;
    end if;
    select d.household,
           case when exists (
             select 1 from public.profile_verifications v
             where v.user_id = d.user_id and v.subject = 'testimony' and v.invalidated_at is null
           ) then d.testimony else '' end
    into household_, text_
    from public.profile_details d
    where d.user_id = req.profile_user_id
    for update;
    select coalesce(nullif(left(btrim(p.first_name), 200), ''), req.title) into name_
    from public.profiles p where p.user_id = req.profile_user_id;

    select p.id, p.image_path into pin, previous from public.pins p
    where p.profile_user_id = req.profile_user_id for update;
    if pin is null then
      insert into public.pins
        (title, description, lat, lng, country, region, city, languages, kind, image_path, profile_user_id)
      values (
        name_, text_, req.lat, req.lng, req.country, req.region, req.city, req.languages, household_, published,
        req.profile_user_id
      )
      returning id into pin;
    else
      -- The same pin, so its conversations stay.
      update public.pins
      set title = name_, description = text_, exact_lat = req.lat, exact_lng = req.lng,
          country = req.country, region = req.region, city = req.city, languages = req.languages, kind = household_,
          image_path = published
      where id = pin;
    end if;

    insert into public.pin_contacts (pin_id, user_id) values (pin, req.profile_user_id)
    on conflict (pin_id) do update set user_id = excluded.user_id;
  end if;

  update public.pin_requests set status = case when approve then 'approved' else 'rejected' end where id = request_id;
  return case when approve and previous is distinct from published then previous end;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pins
-- ---------------------------------------------------------------------------
drop policy "pins: insert" on public.pins;
create policy "pins: insert" on public.pins
  for insert to authenticated with check (public.has_permission_in('pins.write', country_code));
drop policy "pins: update" on public.pins;
create policy "pins: update" on public.pins
  for update to authenticated
  using (public.has_permission_in('pins.write', country_code))
  with check (public.has_permission_in('pins.write', country_code));
drop policy "pins: delete" on public.pins;
create policy "pins: delete" on public.pins
  for delete to authenticated using (public.has_permission_in('pins.write', country_code));

drop policy "pin_contacts: admin" on public.pin_contacts;
create policy "pin_contacts: admin" on public.pin_contacts
  for all to authenticated
  using (public.has_permission_in('pins.write', public.pin_country(pin_id)))
  with check (public.has_permission_in('pins.write', public.pin_country(pin_id)));

create or replace function public.admin_pin_locations()
returns table (pin_id uuid, lat float8, lng float8)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_permission_anywhere('pins.write') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select p.id, p.exact_lat, p.exact_lng from public.pins p where public.has_permission_in('pins.write', p.country_code);
end;
$$;

create or replace function public.admin_profile_pins()
returns table (
  pin_id uuid,
  user_id uuid,
  title text,
  description text,
  country text,
  region text,
  city text,
  languages text[],
  kind text,
  lat float8,
  lng float8,
  exact_lat float8,
  exact_lng float8,
  visible boolean,
  image_path text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.has_permission_anywhere('pins.write') or public.has_permission_anywhere('profiles.authorize_pin')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select p.id, p.profile_user_id, p.title, p.description, p.country, p.region, p.city, p.languages, p.kind,
         p.lat, p.lng, p.exact_lat, p.exact_lng, public.profile_pin_visible(p.profile_user_id), p.image_path
  from public.pins p
  where p.profile_user_id is not null
    and (
      public.has_permission_in('pins.write', p.country_code)
      or public.has_permission_in('profiles.authorize_pin', p.country_code)
      or public.reviews_profile_pin_of(p.profile_user_id)
    )
  order by p.created_at desc;
end;
$$;

create or replace function public.admin_delete_profile_pin(p_pin uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission_anywhere('pins.write') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.pins p
    where p.id = p_pin and p.profile_user_id is not null and not public.has_permission_in('pins.write', p.country_code)
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.pins where id = p_pin and profile_user_id is not null;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Pin images. A file has no country: it takes that of the pins and requests that use it.
-- ---------------------------------------------------------------------------
-- No published pin outside the caller's reach for `p` shows this file.
create function public.pin_image_in_reach(p text, path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission_anywhere(p) and not exists (
    select 1 from public.pins x where x.image_path = path and not public.has_permission_in(p, x.country_code)
  );
$$;

create function public.can_review_request_image(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission('pins.approve') or exists (
    select 1 from public.pin_requests r
    where r.profile_user_id is null and r.image_path = path
      and public.reaches_pin_request(r.pin_id, null, r.country_code)
  );
$$;

create or replace function public.can_read_profile_request_image(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pin_requests r
    where r.profile_user_id is not null and r.image_path = path
      and (
        r.profile_user_id = (select auth.uid())
        or public.reaches_pin_request(r.pin_id, r.profile_user_id, r.country_code)
      )
  );
$$;

drop policy "pin images: insert" on storage.objects;
create policy "pin images: insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pin-images' and (select public.has_permission_anywhere('pins.write')));
drop policy "pin images: update" on storage.objects;
create policy "pin images: update" on storage.objects
  for update to authenticated
  using (bucket_id = 'pin-images' and public.pin_image_in_reach('pins.write', name))
  with check (bucket_id = 'pin-images' and public.pin_image_in_reach('pins.write', name));
drop policy "pin images: delete" on storage.objects;
create policy "pin images: delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pin-images' and public.pin_image_in_reach('pins.write', name));

drop policy "profile pin images: read" on storage.objects;
create policy "profile pin images: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pin-images' and (storage.foldername(name))[1] = 'profile'
    and (public.pin_image_in_reach('profiles.authorize_pin', name) or public.pin_image_in_reach('pins.write', name))
  );
drop policy "profile pin images: insert" on storage.objects;
create policy "profile pin images: insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pin-images' and (storage.foldername(name))[1] = 'profile'
    and (select public.has_permission_anywhere('profiles.authorize_pin'))
  );
drop policy "profile pin images: delete" on storage.objects;
create policy "profile pin images: delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'pin-images' and (storage.foldername(name))[1] = 'profile'
    and public.pin_image_in_reach('profiles.authorize_pin', name)
  );

drop policy "pin request images: read" on storage.objects;
create policy "pin request images: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pin-request-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (public.can_review_request_image(name) and not public.is_profile_request_image(name))
      or public.can_read_profile_request_image(name)
    )
  );
drop policy "pin request images: delete" on storage.objects;
create policy "pin request images: delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'pin-request-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (public.can_review_request_image(name) and not public.is_profile_request_image(name))
    )
  );

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------
create or replace function public.can_edit_project(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_permission('projects.update_any')
    or exists (
      select 1 from public.projects p
      where p.id = pid and public.has_permission_in('projects.update_any', p.country_code)
    )
    or (
      public.has_permission('projects.update_own')
      and exists (
        select 1 from public.projects p
        where p.id = pid and p.created_by = (select auth.uid())
      )
    );
$$;

drop policy "projects: insert" on public.projects;
create policy "projects: insert" on public.projects
  for insert to authenticated
  with check (
    public.has_permission('projects.create')
    and (created_by = (select auth.uid()) or public.has_permission_in('projects.update_any', country_code))
  );
-- `using` looks at the country the project had, `with check` at the one it gets.
drop policy "projects: update" on public.projects;
create policy "projects: update" on public.projects
  for update to authenticated
  using (public.can_edit_project(id))
  with check (
    public.has_permission_in('projects.update_any', country_code)
    or (public.has_permission('projects.update_own') and created_by = (select auth.uid()))
  );
drop policy "projects: delete (admin)" on public.projects;
create policy "projects: delete (admin)" on public.projects
  for delete to authenticated using (public.has_permission_in('projects.delete_any', country_code));

create or replace function public.admin_user_directory()
returns table (
  user_id uuid,
  first_name text,
  last_name text,
  email text,
  creates_projects boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  manages boolean := public.has_permission('users.manage');
  -- Holding a panel permission everywhere shows everyone; in zones, only who has to do with them.
  everywhere boolean := public.has_permission('users.manage')
    or public.has_permission('pins.write')
    or public.has_permission('pins.approve')
    or public.has_permission('projects.update_any')
    or public.has_permission('projects.delete_any')
    or public.has_permission('messages.moderate')
    or public.has_permission('profiles.audit_read');
begin
  if not (
    everywhere
    or public.has_permission_anywhere('pins.write')
    or public.has_permission_anywhere('pins.approve')
    or public.has_permission_anywhere('projects.update_any')
    or public.has_permission_anywhere('projects.delete_any')
  ) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  select
    u.id,
    coalesce(p.first_name, ''),
    coalesce(p.last_name, ''),
    case when manages then u.email::text end,
    public.is_creator(u.id)
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  where everywhere
    -- Their sheet is in the zone.
    or public.has_permission_on_profile('pins.write', u.id)
    or public.has_permission_on_profile('pins.approve', u.id)
    or public.has_permission_on_profile('projects.update_any', u.id)
    or public.has_permission_on_profile('projects.delete_any', u.id)
    -- They sent a request the caller sees.
    or exists (
      select 1 from public.pin_requests r
      where r.requested_by = u.id and public.reaches_pin_request(r.pin_id, r.profile_user_id, r.country_code)
    )
    -- Contact of a pin, or creator of a project, of the zone.
    or exists (
      select 1 from public.pin_contacts c join public.pins x on x.id = c.pin_id
      where c.user_id = u.id and public.has_permission_in('pins.write', x.country_code)
    )
    or exists (
      select 1 from public.projects j
      where j.created_by = u.id
        and (
          public.has_permission_in('projects.update_any', j.country_code)
          or public.has_permission_in('projects.delete_any', j.country_code)
        )
    )
  order by u.created_at desc;
end;
$$;

-- Files of a project already deleted: whoever deletes or edits projects somewhere may clean them up.
create function public.is_orphan_project_path(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (public.has_permission_anywhere('projects.delete_any') or public.has_permission_anywhere('projects.update_any'))
    and not exists (select 1 from public.projects p where p.id::text = (storage.foldername(object_name))[1]);
$$;

drop policy "project images: delete" on storage.objects;
create policy "project images: delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-images' and (public.can_edit_project_path(name) or public.is_orphan_project_path(name)));

revoke all on function
  public.has_permission_anywhere(text),
  public.profile_country(uuid),
  public.has_permission_on_profile(text, uuid),
  public.pin_country(uuid),
  public.reaches_pin_request(uuid, uuid, text),
  public.reviews_profile_pin_of(uuid),
  public.pin_image_in_reach(text, text),
  public.can_review_request_image(text),
  public.is_orphan_project_path(text),
  public.profile_details_guard_zone()
from public, anon, authenticated;
-- Asked by the policies.
grant execute on function
  public.has_permission_anywhere(text),
  public.profile_country(uuid),
  public.has_permission_on_profile(text, uuid),
  public.pin_country(uuid),
  public.reaches_pin_request(uuid, uuid, text),
  public.reviews_profile_pin_of(uuid),
  public.pin_image_in_reach(text, text),
  public.can_review_request_image(text),
  public.is_orphan_project_path(text)
to authenticated;
