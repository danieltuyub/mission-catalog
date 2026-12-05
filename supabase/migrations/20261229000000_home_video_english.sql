-- English title and description of a home video; `title` and `description` are the Spanish ones.
-- Empty falls back to Spanish. Needs 20261227.

alter table public.home_videos
  add column title_en text not null default '' check (char_length(title_en) <= 120),
  add column description_en text not null default '' check (char_length(description_en) <= 300);

grant insert (title_en, description_en), update (title_en, description_en) on public.home_videos to authenticated;
