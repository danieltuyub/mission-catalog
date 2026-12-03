-- Who sends the person: optional, one per profile, not verified and never on the map.
-- Needs 20261206 (profile audit) and 20261217 (`can_read_profile` policies).

create table public.profile_senders (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('ministry', 'church', 'pastor', 'person', 'other')),
  name text not null check (char_length(btrim(name)) between 1 and 150),
  contact_name text not null default '' check (char_length(contact_name) <= 150),
  phone text not null default '' check (char_length(phone) <= 40),
  email text not null default '' check (char_length(email) <= 200),
  created_at timestamptz not null default now(),
  check (btrim(phone) <> '' or btrim(email) <> '')
);

alter table public.profile_senders enable row level security;
revoke all on public.profile_senders from anon, authenticated;
grant select, delete on public.profile_senders to authenticated;
grant insert (user_id, kind, name, contact_name, phone, email) on public.profile_senders to authenticated;
grant update (kind, name, contact_name, phone, email) on public.profile_senders to authenticated;
grant all on public.profile_senders to service_role;

create policy "profile_senders: read" on public.profile_senders
  for select to authenticated using (public.can_read_profile(user_id));
create policy "profile_senders: insert" on public.profile_senders
  for insert to authenticated with check (public.can_edit_profile(user_id));
create policy "profile_senders: update" on public.profile_senders
  for update to authenticated
  using (public.can_edit_profile(user_id))
  with check (public.can_edit_profile(user_id));
create policy "profile_senders: delete" on public.profile_senders
  for delete to authenticated using (public.can_edit_profile(user_id));

create function public.audit_profile_sender()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ignored text[] := array['user_id', 'created_at'];
  old_j jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_j jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  uid uuid := (coalesce(new_j, old_j) ->> 'user_id')::uuid;
begin
  if not exists (select 1 from auth.users where id = uid) or (old_j - ignored) is not distinct from (new_j - ignored) then
    return null;
  end if;
  perform public.audit_write(
    'profile.sender_' || case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'updated' else 'removed' end,
    'profile', uid::text, public.audit_user_email(uid), old_j - ignored, new_j - ignored
  );
  return null;
end;
$$;

revoke all on function public.audit_profile_sender() from public, anon, authenticated;

create trigger profile_senders_audit
  after insert or update or delete on public.profile_senders
  for each row execute function public.audit_profile_sender();
