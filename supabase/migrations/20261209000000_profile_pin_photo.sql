-- Profile pins get a photo, sent with the request and published when it is authorized, and show the
-- verified spiritual skills. Needs 20261205 (profile pins) and 20261208 (verifications).

-- ---------------------------------------------------------------------------
-- The photo of a request
-- ---------------------------------------------------------------------------
-- Replaces the two checks on `image_path`: profile requests may carry one, and theirs may live in another
-- folder (an editor keeps the owner's photo). `submit_profile_pin` validates it.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.pin_requests'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%image_path%'
  loop
    execute format('alter table public.pin_requests drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table public.pin_requests
  add constraint pin_requests_image_own_folder
  check (profile_user_id is not null or image_path is null or image_path like requested_by::text || '/%');

create function public.is_profile_request_image(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pin_requests r where r.profile_user_id is not null and r.image_path = path
  );
$$;

create function public.can_read_profile_request_image(path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pin_requests r
    where r.profile_user_id is not null and r.image_path = path
      and (r.profile_user_id = (select auth.uid()) or public.has_permission('profiles.authorize_pin'))
  );
$$;

revoke all on function public.is_profile_request_image(text), public.can_read_profile_request_image(text)
from public, anon;
grant execute on function public.is_profile_request_image(text), public.can_read_profile_request_image(text)
to authenticated;

-- `pins.approve` keeps reaching the map's requests only; the profile's go to whoever may review them.
drop policy "pin request images: read" on storage.objects;
create policy "pin request images: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pin-request-images'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or ((select public.has_permission('pins.approve')) and not public.is_profile_request_image(name))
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
      or ((select public.has_permission('pins.approve')) and not public.is_profile_request_image(name))
    )
  );

-- Published profile photos live under `profile/`: whoever authorizes pins writes there (removing a file
-- also takes reading it).
create policy "profile pin images: read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pin-images' and (storage.foldername(name))[1] = 'profile'
    and ((select public.has_permission('profiles.authorize_pin')) or (select public.has_permission('pins.write')))
  );
create policy "profile pin images: insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'pin-images' and (storage.foldername(name))[1] = 'profile'
    and (select public.has_permission('profiles.authorize_pin'))
  );
create policy "profile pin images: delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'pin-images' and (storage.foldername(name))[1] = 'profile'
    and (select public.has_permission('profiles.authorize_pin'))
  );

-- ---------------------------------------------------------------------------
-- Requests and administration (new signatures: the added arguments have defaults)
-- ---------------------------------------------------------------------------
drop function public.submit_profile_pin(uuid, float8, float8, text, text, text, text[]);
drop function public.review_profile_pin(uuid, boolean, timestamptz);
drop function public.admin_profile_pins();

-- As before, plus the photo.
create function public.submit_profile_pin(
  target uuid,
  lat float8,
  lng float8,
  country text,
  region text,
  city text,
  languages text[],
  photo text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.profile_details;
  name_ text;
  request uuid;
begin
  if not public.can_edit_profile(target) or not public.has_permission('pins.request') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into d from public.profile_details p where p.user_id = target for update;
  if not found then
    raise exception 'not_found';
  end if;
  select left(btrim(p.first_name), 200) into name_ from public.profiles p where p.user_id = target;
  if coalesce(name_, '') = '' then
    raise exception 'first_name_required';
  end if;
  -- A photo of the caller's own folder, or the one this profile already sent (kept while moving the pin).
  if submit_profile_pin.photo is not null
    and submit_profile_pin.photo not like (select auth.uid())::text || '/%'
    and not exists (
      select 1 from public.pin_requests r
      where r.profile_user_id = target and r.image_path = submit_profile_pin.photo
    )
  then
    raise exception 'invalid_photo';
  end if;

  update public.pin_requests r
  set requested_by = (select auth.uid()),
      title = name_,
      lat = submit_profile_pin.lat,
      lng = submit_profile_pin.lng,
      country = coalesce(submit_profile_pin.country, ''),
      region = coalesce(submit_profile_pin.region, ''),
      city = coalesce(submit_profile_pin.city, ''),
      languages = coalesce(submit_profile_pin.languages, '{}'::text[]),
      kind = d.household,
      image_path = submit_profile_pin.photo,
      created_at = clock_timestamp()
  where r.profile_user_id = target and r.status = 'pending'
  returning r.id into request;

  if request is null then
    insert into public.pin_requests
      (requested_by, profile_user_id, title, lat, lng, country, region, city, languages, kind, image_path, created_at)
    values (
      (select auth.uid()), target, name_, submit_profile_pin.lat, submit_profile_pin.lng,
      coalesce(submit_profile_pin.country, ''), coalesce(submit_profile_pin.region, ''),
      coalesce(submit_profile_pin.city, ''), coalesce(submit_profile_pin.languages, '{}'::text[]),
      d.household, submit_profile_pin.photo, clock_timestamp()
    )
    returning id into request;
  end if;
  return request;
end;
$$;

-- As before, plus the photo: the reviewer copies it to the public bucket (`profile/...`) and passes that
-- path. Returns the pin's previous file when it is no longer used, for the client to remove.
create function public.review_profile_pin(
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
  if not public.has_permission('profiles.authorize_pin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into req from public.pin_requests r
  where r.id = request_id and r.profile_user_id is not null
  for update;
  if not found then
    raise exception 'not_found';
  end if;
  if req.status <> 'pending' then
    raise exception 'already_reviewed';
  end if;
  if req.profile_user_id = (select auth.uid()) then
    raise exception 'own_pin';
  end if;
  if req.created_at is distinct from seen_at then
    raise exception 'content_changed';
  end if;

  if approve then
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

-- As before, plus the photo.
create function public.admin_profile_pins()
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
  if not (public.has_permission('pins.write') or public.has_permission('profiles.authorize_pin')) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select p.id, p.profile_user_id, p.title, p.description, p.country, p.region, p.city, p.languages, p.kind,
         p.lat, p.lng, p.exact_lat, p.exact_lng, public.profile_pin_visible(p.profile_user_id), p.image_path
  from public.pins p
  where p.profile_user_id is not null
  order by p.created_at desc;
end;
$$;

revoke all on function
  public.submit_profile_pin(uuid, float8, float8, text, text, text, text[], text),
  public.review_profile_pin(uuid, boolean, timestamptz, text),
  public.admin_profile_pins()
from public, anon;
grant execute on function
  public.submit_profile_pin(uuid, float8, float8, text, text, text, text[], text),
  public.review_profile_pin(uuid, boolean, timestamptz, text),
  public.admin_profile_pins()
to authenticated;

-- ---------------------------------------------------------------------------
-- Spiritual skills on the pin
-- ---------------------------------------------------------------------------
-- Public, only for a visible pin and while their verification holds (any change invalidates it, so what is
-- held now is what was verified).
create function public.pin_spiritual_skills(p_pin uuid)
returns table (name_es text, name_en text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name_es, s.name_en
  from public.pins p
  join public.profile_verifications v
    on v.user_id = p.profile_user_id and v.subject = 'spiritual_skills' and v.invalidated_at is null
  join public.user_skills u on u.user_id = p.profile_user_id
  join public.skills s on s.id = u.skill_id and s.category = 'spiritual'
  where p.id = p_pin and public.profile_pin_visible(p.profile_user_id)
  order by s.position, s.name_es;
$$;

revoke all on function public.pin_spiritual_skills(uuid) from public;
grant execute on function public.pin_spiritual_skills(uuid) to anon, authenticated;
