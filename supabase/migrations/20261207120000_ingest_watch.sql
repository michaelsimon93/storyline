-- STO-154: tell a person when ingest is down, once, instead of one red alert per failed run (STO-36 will build on this).
-- Both rows are read by the ingest watch job's own loaders, NOT the startup config, so a missing row skips only that job (STO-106).
insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('ingest_fail_alert_minutes', '180', 'int', 1, 10080, false,
   'Alert (once) when ingest has failed every run for this many minutes: the span from its first failure since the last ok run to its latest. Ingest runs every 2 hours in its window, so 180 means three failures in a row');
insert into app_config (key, value, value_type, is_public, description) values
  ('ingest_watch_schedule_et', '"15,45 8-22 * * *"', 'string', false,
   'When the ingest watch runs (cron, ET): twice an hour during the ingest window, a bit after each ingest');
