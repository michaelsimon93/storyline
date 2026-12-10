-- STO-57: post every pick to the Discord picks channel.
-- The worker polls for picks it hasn't posted yet (ADR-003: only the worker calls Discord). It records each pick
-- it posted here, after Discord accepts the message, so a re-run or a restart never posts a pick twice.
-- A separate table, not a column on picks: the feed stays out of the money path and place_pick is untouched.

create table pick_feed_posts (
  pick_id    uuid primary key references picks(id) on delete cascade,
  posted_at  timestamptz not null default now()
);
alter table pick_feed_posts enable row level security;   -- no policies: internal (worker) only
revoke all on pick_feed_posts from anon, authenticated;

-- Settings (ADR-018).
insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('pick_feed_schedule_et', '"* * * * *"', 'string', null, null, false,
   'When the Discord pick feed checks for new picks (cron, ET). Runs with nothing to post write no pipeline_runs row'),
  ('pick_feed_max_per_post', '10', 'int', 1, 10, false,
   'The most picks in one Discord message. More waiting picks go out on the next run, which keeps a burst well under Discord''s webhook rate limit. Max 10: ten worst-case lines fit Discord''s 2,000 characters'),
  ('pick_feed_max_age_minutes', '60', 'int', 1, 1440, false,
   'Picks older than this are never posted: no backfill when the feed is first switched on, and a long Discord outage does not replay hours of picks');

-- The kill switch: off stops posting at the next run, no deploy. On to start (Michael wants it live, Dec 10).
-- Posting also needs DISCORD_PICKS_WEBHOOK_URL in the worker's environment.
insert into feature_flags (key, description, enabled, is_public) values
  ('discord_pick_feed', 'Post each new pick to the Discord picks channel (STO-57). Off: nothing is posted', true, false);
