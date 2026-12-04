-- The home page: its videos (YouTube, at most one on show) and the projects chosen for it. Anyone reads
-- what is on show; `home.manage` administers it. Needs 20261216 (zones, `permissions.scopable`).

insert into public.permissions (key, name_es, name_en, description_es, description_en) values
  ('home.manage', 'Gestionar la página de inicio', 'Manage the home page', 'Elegir el video y los proyectos de la página de inicio.', 'Choose the video and projects of the home page.');

create table public.home_videos (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index home_videos_active_idx on public.home_videos (active) where active;

-- Showing a video takes the previous one down.
create function public.home_videos_single_active()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.active then
    update public.home_videos set active = false where active and id <> new.id;
  end if;
  return new;
end;
$$;

create trigger home_videos_single_active
  before insert or update of active on public.home_videos
  for each row execute function public.home_videos_single_active();

alter table public.home_videos enable row level security;
revoke all on public.home_videos from anon, authenticated;
grant select on public.home_videos to anon, authenticated;
grant insert (title, youtube_id, active), update (title, youtube_id, active), delete on public.home_videos to authenticated;
grant all on public.home_videos to service_role;

create policy "home_videos: read" on public.home_videos
  for select to anon
  using (active);
create policy "home_videos: members read" on public.home_videos
  for select to authenticated
  using (active or (select public.has_permission('home.manage')));
create policy "home_videos: manage" on public.home_videos
  for all to authenticated
  using ((select public.has_permission('home.manage')))
  with check ((select public.has_permission('home.manage')));

create table public.home_projects (
  project_id uuid primary key references public.projects (id) on delete cascade,
  position int not null
);

alter table public.home_projects enable row level security;
revoke all on public.home_projects from anon, authenticated;
grant select on public.home_projects to anon, authenticated;
grant all on public.home_projects to service_role;

create policy "home_projects: read" on public.home_projects
  for select to anon, authenticated
  using (true);

-- The whole selection at once, in order. The only way to write it.
create function public.set_home_projects(project_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('home.manage') then
    raise exception 'forbidden';
  end if;
  if coalesce(cardinality(project_ids), 0) > 6 then
    raise exception 'too_many';
  end if;
  delete from public.home_projects where true;
  insert into public.home_projects (project_id, position)
  select id, n from unnest(project_ids) with ordinality as chosen (id, n);
end;
$$;

revoke all on function public.set_home_projects(uuid[]) from public, anon;
grant execute on function public.set_home_projects(uuid[]) to authenticated;

-- Test video.
insert into public.home_videos (title, youtube_id, active) values ('Video de prueba', 'oePQkt3L-uo', true);
