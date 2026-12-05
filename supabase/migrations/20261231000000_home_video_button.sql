-- Where the button beside a home video leads, chosen per video; by default there is none. Needs 20261229.

alter table public.home_videos
  add column button text not null default 'none' check (button in ('none', 'projects', 'map', 'contact', 'project')),
  -- Only for `project`. A deleted project leaves the video without a button.
  add column button_project_id uuid references public.projects (id) on delete set null;

grant insert (button, button_project_id), update (button, button_project_id) on public.home_videos to authenticated;
