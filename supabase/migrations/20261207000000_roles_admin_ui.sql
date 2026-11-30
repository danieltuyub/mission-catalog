-- What the roles screens need: names for the admin panel without `users.manage`, the audit of an account
-- created with several roles, and the end of the single-role signature.
-- Needs 20261202 (audit) and 20261203 (roles as data).

-- ---------------------------------------------------------------------------
-- Names for the admin panel: whoever can open a tab sees who is who. The email only with `users.manage`.
-- ---------------------------------------------------------------------------
create function public.admin_user_directory()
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
begin
  if not (
    manages
    or public.has_permission('pins.write')
    or public.has_permission('pins.approve')
    or public.has_permission('projects.update_any')
    or public.has_permission('projects.delete_any')
    or public.has_permission('messages.moderate')
    or public.has_permission('profiles.audit_read')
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
  order by u.created_at desc;
end;
$$;

-- ---------------------------------------------------------------------------
-- An account created with several roles. The single-role signature stays for the deployed function
-- (removed in a later migration).
-- ---------------------------------------------------------------------------
create function public.audit_user_created(target uuid, new_roles text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('users.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  perform public.audit_write(
    'user.created', 'user', target::text, public.audit_user_email(target), null, jsonb_build_object('roles', new_roles)
  );
end;
$$;

revoke all on function public.admin_user_directory(), public.audit_user_created(uuid, text[]) from public, anon;
grant execute on function public.admin_user_directory(), public.audit_user_created(uuid, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- The app sends the list of roles now
-- ---------------------------------------------------------------------------
drop function public.admin_set_user_role(uuid, text);
