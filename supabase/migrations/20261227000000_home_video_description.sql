-- A few words shown beside the video of the home page. Needs 20261226.

alter table public.home_videos
  add column description text not null default '' check (char_length(description) <= 300);

grant insert (description), update (description) on public.home_videos to authenticated;
