-- STO-199: a game-status poll keeps games.status fresh while games are on, so cards read Live and Final within a couple
-- of minutes (STO-197). Ingest alone updates it every 2 hours and stops at 10 PM ET. All day: a run with no game between
-- tip-off and final is one query and no ESPN call. Read by the job's own tolerant loader (STO-106), validated by the
-- _schedule_et trigger.
insert into app_config (key, value, value_type, is_public, description) values
  ('game_status_schedule_et', '"*/2 * * * *"', 'string', false,
   'When the game-status poll runs (cron, ET). It asks ESPN only while a game on the slate has tipped off and is not final, so idle runs are one cheap query');
