-- STO-264 (STO-23): the live scoreboard shows the game clock. Michael (Dec 20) picked "last-known clock, faster poll":
-- the card shows ESPN's clock as of the last check, and the poll runs every 15 seconds instead of every minute, so the
-- clock steps but never shows a time that wasn't true. (A clock ticking in the browser was rejected: the NBA clock stops
-- for every foul and timeout, so it would run ahead and snap back.)

-- ESPN's displayClock ("6:20", "45.3") while the period is being played. Null at breaks (ESPN's clock is stale there)
-- and once final. Read by the same public select grant as the rest of game_live.
alter table game_live add column clock text check (clock ~ '^[0-9]{1,2}(:[0-9]{2}|\.[0-9])?$');

-- Cron can't go below a minute, and schedules are kept to 5-field cron on purpose (scenario_02), so the poll becomes an
-- interval in seconds, like the price poller. The worker reads it with the tolerant schedule loader (jobSchedules.ts):
-- a missing or bad row unschedules only this job and alerts.
delete from app_config where key = 'live_stats_schedule_et';
insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('live_stats_interval_seconds', '15', 'int', 10, 60, false,
   'How often the live-stats poll runs, in seconds (STO-264: often enough that the game clock stays close). It asks ESPN only while a carded game is in progress, or just went final, so idle runs are one cheap query and write no pipeline_runs row. Keep it above live_stats_deadline_seconds, or polls get skipped');

-- A run must finish inside the interval, or the scheduler skips the next one (no overlap).
update app_config
   set value = '12', max_value = 55,
       description = 'How long the live-stats poll waits for one game''s ESPN summary, retries included. Summaries are fetched together, so this caps a run; keep it under live_stats_interval_seconds'
 where key = 'live_stats_deadline_seconds';
