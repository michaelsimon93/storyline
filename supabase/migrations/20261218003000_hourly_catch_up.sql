-- STO-202: Kalshi sometimes lists the day's props late (Dec 11: ~10:25 AM ET, after the last 8:50 retry), and that day got no
-- stories. The 6 AM chain stays as it is; from there ingest, the ESPN pull, story, curate and publish run again every hour until
-- 6 PM ET. The worker skips the ESPN pull, story, curate and publish without a trace once the day has cards, and while no props
-- are listed for a game that hasn't tipped, so the hourly runs cost one query on a normal day.
-- Daily order, ET, each hour 6-18: :00 ingest -> :10 ESPN -> :25 story -> :35 curate -> :50 publish. X stays once a day (6:15).
-- Ingest keeps its 8 PM and 10 PM runs for tip-off and injury changes. A noon check alerts once if a game day still has no cards.
update app_config set value = '"0 6-18,20,22 * * *"',
  description = 'When ingest runs (cron, ET): hourly 6am-6pm so late-listed props are found within the hour, then 8pm and 10pm for tip-off and injury changes'
  where key = 'ingest_schedule_et';
update app_config set value = '"10 6-18 * * *"',
  description = 'When the ESPN context pull runs (cron, ET): hourly 6am-6pm, after each ingest. Does nothing once the day has cards, or while no props are listed'
  where key = 'context_espn_schedule_et';
update app_config set value = '"25 6-18 * * *"',
  description = 'When the story step runs (cron, ET): hourly 6am-6pm. Does nothing once the day has cards, or while no props are listed'
  where key = 'story_schedule_et';
update app_config set value = '"35 6-18 * * *"',
  description = 'When curation runs (cron, ET): hourly 6am-6pm. Refuses unless today''s latest story run succeeded; does nothing once the day has cards, or while no props are listed'
  where key = 'curate_schedule_et';
update app_config set value = '"50 6-18 * * *"',
  description = 'When the day''s cards are published (cron, ET): hourly 6am-6pm. Does nothing once the day has cards, or while no props are listed'
  where key = 'publish_schedule_et';
insert into app_config (key, value, value_type, is_public, description) values
  ('publish_watch_schedule_et', '"0 12 * * *"', 'string', false,
   'When the publish watch runs (cron, ET): once, at the hour by which a game day should have cards. It alerts once if the day has games and no cards');
