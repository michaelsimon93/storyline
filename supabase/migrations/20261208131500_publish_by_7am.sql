-- STO-194: storylines are live by 7 AM ET, so people wake up to them (was 10:15).
-- Kalshi opened the Dec 6 props around 3:40-4:00 AM ET (one day of data), so the chain starts at 6:00.
-- Story, curate and publish run again at 8 (after the 8:00 ingest) in case props were listed late. The worker's untilPublished
-- guard makes the 8:xx story and curate runs do nothing once the day has cards; publish already does nothing on a published day.
-- One cron pattern per job, so the retry keeps the early run's minute: 6:25/8:25, 6:35/8:35, 6:50/8:50.
-- Daily order, ET: 6:00 ingest -> 6:10 ESPN context -> 6:15 X -> 6:25 story -> 6:35 curate -> 6:50 publish; retry 8:00 ingest -> 8:25 -> 8:35 -> 8:50.
update app_config set value = '"0 6-22/2 * * *"',
  description = 'When ingest runs (cron, ET): every 2 hours from 6am to 10pm. The 6am run feeds the morning publish; later runs pick up tip-off and injury changes'
  where key = 'ingest_schedule_et';
update app_config set value = '"15,45 6-22 * * *"',
  description = 'When the ingest watch runs (cron, ET): twice an hour during the ingest window, a bit after each ingest'
  where key = 'ingest_watch_schedule_et';
update app_config set value = '"10 6 * * *"',
  description = 'When the ESPN context pull runs (cron, ET): once a day, after the 6am ingest and before the story step'
  where key = 'context_espn_schedule_et';
update app_config set value = '"15 6 * * *"',
  description = 'When the X search runs (cron, ET): once a day, after the ESPN context pull (6:10) and before the story step (6:25). The context_x flag decides whether it does anything'
  where key = 'context_x_schedule_et';
update app_config set value = '"25 6,8 * * *"',
  description = 'When the story step runs (cron, ET): 6:25, then 8:25 as a retry after the 8am ingest. The retry does nothing once the day has cards'
  where key = 'story_schedule_et';
update app_config set value = '"35 6,8 * * *"',
  description = 'When curation runs (cron, ET): 6:35, then 8:35 as a retry. Each refuses to run unless today''s latest story run succeeded, and does nothing once the day has cards'
  where key = 'curate_schedule_et';
update app_config set value = '"50 6,8 * * *"',
  description = 'When the day''s cards are published (cron, ET): 6:50, then 8:50 as a retry. Does nothing once the day has cards'
  where key = 'publish_schedule_et';
