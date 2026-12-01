-- As in 20261209, but an admin may review their own request. The audit log keeps who did it.
-- `create or replace` keeps the grants.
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
  if req.profile_user_id = (select auth.uid()) and not public.is_admin() then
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
