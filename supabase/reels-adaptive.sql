-- Optional low-bitrate sources for adaptive reel playback.
-- Run once in Supabase SQL Editor before adding these URLs in /admin/content.
-- Existing video_url remains the standard-quality source and existing rows are unchanged.
alter table public.reels
  add column if not exists video_url_medium text,
  add column if not exists video_url_low text;

comment on column public.reels.video_url_medium is 'Optional lower-bitrate MP4/source for constrained 3G connections';
comment on column public.reels.video_url_low is 'Optional low-bitrate MP4/source for 2G/data-saver connections';
