-- The owner of a pin proposes changes to it; an admin with `pins.approve` reviews them. The live pin does not
-- change until then. A proposal is a `pin_requests` row with `pin_id`: one queue, one history, one audit trail.
-- The place of a pin is not part of it (it is chosen once, on the map). Needs 20261205 (profile pins).

-- ---------------------------------------------------------------------------
-- Who owns a pin: whoever is its contact the first time, which is the requester when an admin approves
-- the request. Not readable by anon or authenticated (the select grant of `pins` is by column).
-- ---------------------------------------------------------------------------
alter table public.pins
  add column created_by uuid references auth.users (id) on delete set null;

-- Without this the backfill would fill the audit trail with a change per pin.
alter table public.pins disable trigger pins_audit;
update public.pins p
set created_by = c.user_id
from public.pin_contacts c
where c.pin_id = p.id and p.profile_user_id is null and p.created_by is null;
alter table public.pins enable trigger pins_audit;

create function public.pin_contacts_set_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.pins set created_by = new.user_id
  where id = new.pin_id and created_by is null and profile_user_id is null;
  return null;
end;
$$;

create trigger pin_contacts_set_owner
  after insert on public.pin_contacts
  for each row execute function public.pin_contacts_set_owner();

-- As in 20261202; an owner being set is no change worth recording.
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Bookkeeping and the published (randomised) pin place: noise, not changes.
  ignored text[] := array['updated_at', 'created_at', 'lat', 'lng']
    || case when tg_argv[0] = 'pin' then array['created_by'] else '{}'::text[] end;
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_j jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end;
  before_j jsonb := '{}'::jsonb;
  after_j jsonb := '{}'::jsonb;
  k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(new_j) loop
      if not (k = any (ignored)) and (new_j -> k) is distinct from (old_j -> k) then
        before_j := before_j || jsonb_build_object(k, old_j -> k);
        after_j := after_j || jsonb_build_object(k, new_j -> k);
      end if;
    end loop;
    if after_j = '{}'::jsonb then
      return null;
    end if;
  else
    before_j := old_j - ignored;
  end if;

  perform public.audit_write(
    tg_argv[0] || case tg_op when 'UPDATE' then '.updated' else '.deleted' end,
    tg_argv[0],
    coalesce(new_j, old_j) ->> 'id',
    coalesce(new_j, old_j) ->> tg_argv[1],
    before_j,
    case when tg_op = 'UPDATE' then after_j end
  );
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Proposals
-- ---------------------------------------------------------------------------
alter table public.pin_requests
  add column pin_id uuid references public.pins (id) on delete cascade,
  -- With no new photo: take the current one away.
  add column remove_image boolean not null default false,
  add constraint pin_requests_edit_is_not_profile check (pin_id is null or profile_user_id is null),
  add constraint pin_requests_remove_image_needs_pin check (not remove_image or pin_id is not null);

create unique index pin_requests_edit_pending_idx
  on public.pin_requests (pin_id) where status = 'pending' and pin_id is not null;

-- Proposals are filed and reviewed through the functions below only, and do not use the slots for new pins.
drop policy "pin_requests: create" on public.pin_requests;
create policy "pin_requests: create" on public.pin_requests
  for insert to authenticated
  with check (
    requested_by = (select auth.uid())
    and profile_user_id is null
    and pin_id is null
    and status = 'pending'
    and (select public.has_permission('pins.request'))
    and (select public.pending_pin_requests((select auth.uid()))) < 5
  );

drop policy "pin_requests: review" on public.pin_requests;
create policy "pin_requests: review" on public.pin_requests
  for update to authenticated
  using (profile_user_id is null and pin_id is null and (select public.has_permission('pins.approve')))
  with check (profile_user_id is null and pin_id is null and (select public.has_permission('pins.approve')));

create or replace function public.pending_pin_requests(uid uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.pin_requests
  where requested_by = uid and status = 'pending' and profile_user_id is null and pin_id is null;
$$;

-- The pins the caller owns, with their exact place (theirs to know) and the proposal waiting, if any.
create function public.my_pins()
returns table (
  id uuid,
  title text,
  description text,
  lat float8,
  lng float8,
  image_path text,
  country text,
  region text,
  city text,
  languages text[],
  kind text,
  created_at timestamptz,
  pending jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.description, p.exact_lat, p.exact_lng, p.image_path, p.country, p.region, p.city,
         p.languages, p.kind, p.created_at,
         (select to_jsonb(r) from public.pin_requests r where r.pin_id = p.id and r.status = 'pending')
  from public.pins p
  where p.created_by = (select auth.uid()) and p.profile_user_id is null
  order by p.created_at desc;
$$;

revoke all on function public.my_pins() from public, anon;
grant execute on function public.my_pins() to authenticated;

-- Files the proposal for a pin of the caller, or replaces the one still waiting. Returns its id.
-- `p_image`: a new photo, in the caller's folder of the private bucket; `p_remove_image`: no photo at all.
create function public.submit_pin_edit(
  p_pin uuid,
  p_title text,
  p_description text,
  p_country text,
  p_region text,
  p_city text,
  p_kind text,
  p_languages text[],
  p_image text default null,
  p_remove_image boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  pin_ public.pins;
  title_ text := left(btrim(coalesce(p_title, '')), 200);
  description_ text := left(btrim(coalesce(p_description, '')), 2000);
  country_ text := btrim(coalesce(p_country, ''));
  region_ text := btrim(coalesce(p_region, ''));
  city_ text := btrim(coalesce(p_city, ''));
  languages_ text[] := coalesce(p_languages, '{}'::text[]);
  request uuid;
begin
  if me is null or not public.has_permission('pins.request') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  -- Locked: it serialises the owner's saves and a review.
  select * into pin_ from public.pins p
  where p.id = p_pin and p.created_by = me and p.profile_user_id is null
  for update;
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if title_ = '' then
    raise exception 'title_required';
  end if;
  if (p_image is not null and p_image not like me::text || '/%') or (p_image is not null and coalesce(p_remove_image, false)) then
    raise exception 'invalid_photo';
  end if;
  if p_image is null and not coalesce(p_remove_image, false)
    and title_ = pin_.title and description_ = coalesce(pin_.description, '')
    and country_ = pin_.country and region_ = pin_.region and city_ = pin_.city
    and p_kind is not distinct from pin_.kind and languages_ = pin_.languages then
    raise exception 'no_changes';
  end if;

  update public.pin_requests r
  set title = title_, description = description_, country = country_, region = region_, city = city_,
      kind = p_kind, languages = languages_, image_path = p_image, remove_image = coalesce(p_remove_image, false),
      requested_by = me, created_at = clock_timestamp()
  where r.pin_id = p_pin and r.status = 'pending'
  returning r.id into request;

  if request is null then
    insert into public.pin_requests
      (requested_by, pin_id, title, description, lat, lng, image_path, remove_image, country, region, city, languages, kind, created_at)
    values
      (me, p_pin, title_, description_, pin_.exact_lat, pin_.exact_lng, p_image, coalesce(p_remove_image, false),
       country_, region_, city_, languages_, p_kind, clock_timestamp())
    returning id into request;
  end if;
  return request;
end;
$$;

revoke all on function public.submit_pin_edit(uuid, text, text, text, text, text, text, text[], text, boolean) from public, anon;
grant execute on function public.submit_pin_edit(uuid, text, text, text, text, text, text, text[], text, boolean) to authenticated;

-- Applies or rejects a proposal. `seen_at` is its `created_at` as the reviewer read it (a replacement moves it).
-- The reviewer may correct the place, type and languages, as with a new pin. A new photo is copied to the
-- public bucket first and passed as `p_photo`. Returns the public photo the pin no longer uses, for the caller to delete.
create function public.review_pin_edit(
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
  if not public.has_permission('pins.approve') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into req from public.pin_requests r
  where r.id = request_id and r.pin_id is not null
  for update;
  if not found then
    raise exception 'not_found';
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

revoke all on function public.review_pin_edit(uuid, boolean, timestamptz, text, text, text, text, text[], text) from public, anon;
grant execute on function public.review_pin_edit(uuid, boolean, timestamptz, text, text, text, text, text[], text) to authenticated;

-- ---------------------------------------------------------------------------
-- Audit: apart from the requests for new pins
-- ---------------------------------------------------------------------------
create or replace function public.audit_pin_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  entity text := case
    when new.pin_id is not null then 'pin_edit_request'
    when new.profile_user_id is null then 'pin_request'
    else 'profile_pin_request'
  end;
begin
  if tg_op = 'INSERT' then
    perform public.audit_write(
      entity || '.created', entity, new.id::text, new.title, null,
      jsonb_build_object('requested_by', new.requested_by)
    );
  elsif old.status is distinct from new.status then
    perform public.audit_write(
      entity || '.' || case new.status when 'pending' then 'reopened' else new.status end,
      entity, new.id::text, new.title,
      jsonb_build_object('status', old.status),
      jsonb_build_object('status', new.status, 'requested_by', new.requested_by)
    );
  else
    -- A waiting request replaced by a newer one.
    perform public.audit_write(
      entity || '.updated', entity, new.id::text, new.title, null,
      jsonb_build_object('requested_by', new.requested_by)
    );
  end if;
  return null;
end;
$$;

drop trigger pin_requests_audit_replace on public.pin_requests;
create trigger pin_requests_audit_replace
  after update on public.pin_requests
  for each row
  when ((new.profile_user_id is not null or new.pin_id is not null) and old.status = new.status and old.created_at is distinct from new.created_at)
  execute function public.audit_pin_request();
