-- What was verified: each verification keeps a copy of the content, so a validator can see what changed
-- since. Readable by whoever reads the verification (the same people who read the profile).
-- Needs 20261204 (profile details and verifications).

-- `testimony`: the text. `spiritual_skills`: [{id, name_es, name_en}], names included because a skill
-- nobody holds can be deleted. Null on verifications invalidated before this column existed.
alter table public.profile_verifications add column content jsonb;

create function public.profile_verified_content(target uuid, what text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case what
    when 'testimony' then
      (select to_jsonb(d.testimony) from public.profile_details d where d.user_id = target)
    when 'spiritual_skills' then
      (
        select coalesce(
          jsonb_agg(jsonb_build_object('id', s.id, 'name_es', s.name_es, 'name_en', s.name_en) order by s.position, s.name_es),
          '[]'::jsonb
        )
        from public.user_skills us
        join public.skills s on s.id = us.skill_id
        where us.user_id = target and s.category = 'spiritual'
      )
  end;
$$;

revoke all on function public.profile_verified_content(uuid, text) from public, anon, authenticated;

-- A verification that still holds was made over the current content.
update public.profile_verifications
set content = public.profile_verified_content(user_id, subject)
where invalidated_at is null;

-- As in 20261204, plus the copy. `create or replace` keeps the grants.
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
  if not public.has_permission('profiles.verify') then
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
