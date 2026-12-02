-- Zones and scoped roles. A zone is a set of countries; a role held with zones is worth only inside them.
-- Phase 2 of docs/plans/zone-admins.md: nothing asks about a country yet (phase 3), so a role held with zones
-- grants nothing through `has_permission`. Needs 20261203 (roles as data), 20261206 (audit) and 20261215.

-- ---------------------------------------------------------------------------
-- Which permissions can be limited to zones. Any other is only ever global.
-- ---------------------------------------------------------------------------
alter table public.permissions add column scopable boolean not null default false;
update public.permissions set scopable = true
where key in (
  'pins.approve', 'pins.write',
  'profiles.read_all', 'profiles.verify', 'profiles.edit_any', 'profiles.authorize_pin',
  'projects.update_any', 'projects.delete_any'
);

-- A role that grants nothing until it has zones.
alter table public.roles
  add column requires_zone boolean not null default false,
  add constraint roles_requires_zone_check check (not requires_zone or id not in ('admin', 'subscriber'));

-- The generic zone administrator. Who holds it, where, and what it can do are edited from the app.
-- Setting it up is not a change somebody made: no audit entries.
alter table public.roles disable trigger roles_audit;
alter table public.role_permissions disable trigger role_permissions_audit;
insert into public.roles (id, name_es, name_en, system, requestable, requires_zone)
values ('zone_admin', 'Administrador de zona', 'Zone administrator', true, false, true);
insert into public.role_permissions (role, permission)
select 'zone_admin', key from public.permissions where scopable;
alter table public.roles enable trigger roles_audit;
alter table public.role_permissions enable trigger role_permissions_audit;

-- ---------------------------------------------------------------------------
-- Zones. Written through the functions below only.
-- ---------------------------------------------------------------------------
create table public.zones (
  id uuid primary key default gen_random_uuid(),
  name_es text not null check (char_length(btrim(name_es)) between 1 and 80),
  name_en text not null check (char_length(btrim(name_en)) between 1 and 80),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index zones_name_es_idx on public.zones (lower(btrim(name_es)));

create table public.zone_countries (
  zone_id uuid not null references public.zones (id) on delete cascade,
  country_code text not null references public.countries (code),
  primary key (zone_id, country_code)
);
create index zone_countries_country_idx on public.zone_countries (country_code);

-- No row: the role is global (unless it requires a zone). A zone in use cannot be deleted: losing the rows
-- would turn a limited role into a global one.
create table public.user_role_zones (
  user_id uuid not null,
  role text not null check (role not in ('admin', 'subscriber')),
  zone_id uuid not null references public.zones (id) on delete restrict,
  primary key (user_id, role, zone_id),
  foreign key (user_id, role) references public.user_roles (user_id, role) on delete cascade
);
create index user_role_zones_zone_idx on public.user_role_zones (zone_id);
create index user_role_zones_role_idx on public.user_role_zones (role);

alter table public.zones enable row level security;
alter table public.zone_countries enable row level security;
alter table public.user_role_zones enable row level security;
revoke all on public.zones, public.zone_countries, public.user_role_zones from anon, authenticated;
grant select on public.zones, public.zone_countries, public.user_role_zones to authenticated;
grant all on public.zones, public.zone_countries, public.user_role_zones to service_role;

create policy "zones: read" on public.zones for select to authenticated using (true);
create policy "zone_countries: read" on public.zone_countries for select to authenticated using (true);
create policy "user_role_zones: read" on public.user_role_zones
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- Base zones: the inhabited continents and Latin America.
with seeded as (
  insert into public.zones (name_es, name_en) values
    ('África', 'Africa'),
    ('Asia', 'Asia'),
    ('Europa', 'Europe'),
    ('Norteamérica', 'North America'),
    ('Oceanía', 'Oceania'),
    ('Sudamérica', 'South America'),
    ('Latinoamérica', 'Latin America')
  returning id, name_en
)
insert into public.zone_countries (zone_id, country_code)
select s.id, c.code
from seeded s
join public.countries c on
  c.continent = replace(lower(s.name_en), ' ', '_')
  or (
    s.name_en = 'Latin America'
    and (
      c.continent = 'south_america'
      -- Mexico, Central America and the Spanish-speaking Caribbean.
      or c.code in ('MX', 'BZ', 'CR', 'SV', 'GT', 'HN', 'NI', 'PA', 'CU', 'DO', 'PR')
    )
  );

-- ---------------------------------------------------------------------------
-- A role held with zones, or that requires them, has only scopable permissions
-- ---------------------------------------------------------------------------
create function public.role_is_scopable(role_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.role_permissions rp
    join public.permissions p on p.key = rp.permission
    where rp.role = role_id and not p.scopable
  );
$$;

create function public.user_role_zones_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Not at the same time as a change of that role's permissions.
  perform pg_advisory_xact_lock(hashtext('public.roles'));
  if not public.role_is_scopable(new.role) then
    raise exception 'role_not_scopable';
  end if;
  return new;
end;
$$;

create trigger user_role_zones_guard
  before insert or update on public.user_role_zones
  for each row execute function public.user_role_zones_guard();

create function public.role_permissions_guard_scope()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.roles'));
  if not exists (select 1 from public.permissions p where p.key = new.permission and p.scopable)
     and (
       exists (select 1 from public.roles r where r.id = new.role and r.requires_zone)
       or exists (select 1 from public.user_role_zones z where z.role = new.role)
     ) then
    raise exception 'role_zoned';
  end if;
  return new;
end;
$$;

create trigger role_permissions_guard_scope
  before insert or update on public.role_permissions
  for each row execute function public.role_permissions_guard_scope();

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
-- Everywhere: only what is held globally.
create or replace function public.has_permission(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = (select auth.uid())
      -- A blocked account loses its permissions at once, not when its access token expires.
      and not exists (
        select 1 from auth.users u where u.id = ur.user_id and u.banned_until > now()
      )
      and (
        ur.role = 'admin'
        or (
          exists (select 1 from public.role_permissions rp where rp.role = ur.role and rp.permission = p)
          and not exists (select 1 from public.roles r where r.id = ur.role and r.requires_zone)
          and not exists (
            select 1 from public.user_role_zones z where z.user_id = ur.user_id and z.role = ur.role
          )
        )
      )
  );
$$;

-- In one country (ISO code): held globally, or through a role with an active zone that has that country.
-- What has no country (null) takes the global permission.
create function public.has_permission_in(p text, country text)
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
    join public.zone_countries zc on zc.zone_id = z.id and zc.country_code = has_permission_in.country
    join public.role_permissions rp on rp.role = urz.role and rp.permission = p
    join public.permissions pm on pm.key = rp.permission and pm.scopable
    where urz.user_id = (select auth.uid())
      and not exists (
        select 1 from auth.users u where u.id = urz.user_id and u.banned_until > now()
      )
  );
$$;

revoke all on function public.has_permission_in(text, text) from public, anon;
grant execute on function public.has_permission_in(text, text) to authenticated;

-- What the app offers is what is held everywhere. Zones reach the panel with its interface (phase 4).
create or replace function public.my_permissions()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'roles',
    coalesce(
      (select jsonb_agg(role order by role) from public.user_roles where user_id = (select auth.uid())),
      '[]'::jsonb
    ),
    'permissions',
    coalesce(
      case
        when exists (
          select 1 from public.user_roles where user_id = (select auth.uid()) and role = 'admin'
        ) then '["*"]'::jsonb
      end,
      (
        select coalesce(jsonb_agg(distinct rp.permission), '[]'::jsonb)
        from public.user_roles ur
        join public.role_permissions rp on rp.role = ur.role
        where ur.user_id = (select auth.uid())
          and not exists (select 1 from public.roles r where r.id = ur.role and r.requires_zone)
          and not exists (
            select 1 from public.user_role_zones z where z.user_id = ur.user_id and z.role = ur.role
          )
      )
    )
  );
$$;

-- ---------------------------------------------------------------------------
-- Zone management (admin only)
-- ---------------------------------------------------------------------------
-- Creates a zone (`zone_id` null) or edits one, with its countries as a whole. Returns the id.
create function public.admin_save_zone(
  zone_id uuid,
  zone_name_es text,
  zone_name_en text,
  is_active boolean,
  country_codes text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  zid uuid := admin_save_zone.zone_id;
  wanted text[] := array(
    select distinct c from unnest(coalesce(country_codes, '{}'::text[])) as c order by c
  );
  held text[];
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (
    select 1 from unnest(wanted) as w (code)
    where not exists (select 1 from public.countries c where c.code = w.code)
  ) then
    raise exception 'invalid_country';
  end if;

  if zid is null then
    insert into public.zones (name_es, name_en, active)
    values (btrim(zone_name_es), btrim(zone_name_en), coalesce(is_active, true))
    returning id into zid;
  else
    update public.zones z
    set name_es = btrim(zone_name_es), name_en = btrim(zone_name_en), active = coalesce(is_active, z.active)
    where z.id = zid;
    if not found then
      raise exception 'not_found';
    end if;
  end if;

  held := array(select zc.country_code from public.zone_countries zc where zc.zone_id = zid order by 1);
  delete from public.zone_countries zc where zc.zone_id = zid and zc.country_code <> all (wanted);
  insert into public.zone_countries (zone_id, country_code)
  select zid, w.code from unnest(wanted) as w (code)
  on conflict do nothing;

  if held is distinct from wanted then
    perform public.audit_write(
      'zone.countries_changed', 'zone', zid::text, btrim(zone_name_es),
      jsonb_build_object('countries', held), jsonb_build_object('countries', wanted)
    );
  end if;
  return zid;
end;
$$;

create function public.admin_delete_zone(zone_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (select 1 from public.user_role_zones z where z.zone_id = admin_delete_zone.zone_id) then
    raise exception 'zone_in_use';
  end if;
  delete from public.zones z where z.id = admin_delete_zone.zone_id;
  if not found then
    raise exception 'not_found';
  end if;
end;
$$;

-- Where a user holds a role, replaced as a whole. Gives the role if not held, in the same step, so it is never
-- global in between. No zones: global (nothing, for a role that requires them).
create function public.admin_set_role_zones(target uuid, role_id text, zone_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  wanted uuid[] := array(select distinct z from unnest(coalesce(zone_ids, '{}'::uuid[])) as z order by z);
  held uuid[];
  roles_before text[];
begin
  perform pg_advisory_xact_lock(hashtext('public.admin_accounts'));
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if target = (select auth.uid()) then
    raise exception 'own_role';
  end if;
  if not exists (select 1 from auth.users where id = target) then
    raise exception 'not_found';
  end if;
  if role_id in ('admin', 'subscriber') or not exists (select 1 from public.roles r where r.id = role_id) then
    raise exception 'invalid_role';
  end if;
  if exists (
    select 1 from unnest(wanted) as w (id)
    where not exists (select 1 from public.zones z where z.id = w.id)
  ) then
    raise exception 'invalid_zone';
  end if;

  roles_before := array(select ur.role from public.user_roles ur where ur.user_id = target order by 1);
  insert into public.user_roles (user_id, role) values (target, role_id) on conflict do nothing;
  if not (role_id = any (roles_before)) then
    perform public.audit_write(
      'user.role_changed', 'user', target::text, public.audit_user_email(target),
      jsonb_build_object('roles', roles_before),
      jsonb_build_object('roles', array(select ur.role from public.user_roles ur where ur.user_id = target order by 1))
    );
  end if;

  held := array(
    select z.zone_id from public.user_role_zones z where z.user_id = target and z.role = role_id order by 1
  );
  delete from public.user_role_zones z
  where z.user_id = target and z.role = role_id and z.zone_id <> all (wanted);
  insert into public.user_role_zones (user_id, role, zone_id)
  select target, role_id, w.id from unnest(wanted) as w (id)
  on conflict do nothing;

  if held is distinct from wanted then
    perform public.audit_write(
      'user.role_zones_changed', 'user', target::text, public.audit_user_email(target),
      jsonb_build_object('role', role_id, 'zones',
        array(select z.name_es from public.zones z where z.id = any (held) order by 1)),
      jsonb_build_object('role', role_id, 'zones',
        array(select z.name_es from public.zones z where z.id = any (wanted) order by 1))
    );
  end if;
end;
$$;

-- Marks a role as worth nothing without zones, or lifts it.
create function public.admin_set_role_requires_zone(role_id text, required boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.roles'));
  if not public.is_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if role_id in ('admin', 'subscriber') or not exists (select 1 from public.roles r where r.id = role_id) then
    raise exception 'invalid_role';
  end if;
  if required then
    if not public.role_is_scopable(role_id) then
      raise exception 'role_not_scopable';
    end if;
  elsif exists (
    -- Lifting it would turn whoever holds the role without zones into a global holder.
    select 1 from public.user_roles ur
    where ur.role = role_id
      and exists (select 1 from public.roles r where r.id = ur.role and r.requires_zone)
      and not exists (select 1 from public.user_role_zones z where z.user_id = ur.user_id and z.role = ur.role)
  ) then
    raise exception 'role_has_unzoned_holders';
  end if;
  update public.roles r set requires_zone = required where r.id = role_id;
end;
$$;

revoke all on function
  public.role_is_scopable(text),
  public.user_role_zones_guard(),
  public.role_permissions_guard_scope(),
  public.admin_save_zone(uuid, text, text, boolean, text[]),
  public.admin_delete_zone(uuid),
  public.admin_set_role_zones(uuid, text, uuid[]),
  public.admin_set_role_requires_zone(text, boolean)
from public, anon, authenticated;
grant execute on function
  public.admin_save_zone(uuid, text, text, boolean, text[]),
  public.admin_delete_zone(uuid),
  public.admin_set_role_zones(uuid, text, uuid[]),
  public.admin_set_role_requires_zone(text, boolean)
to authenticated;

-- Created, changed, deleted (its countries and who holds it are written by the functions above).
create trigger zones_audit
  after insert or update or delete on public.zones
  for each row execute function public.audit_table_change('zone', 'name_es');
