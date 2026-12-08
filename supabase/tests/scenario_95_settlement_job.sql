-- STO-13: the settlement job's settings and its alert record (ADR-016, ADR-018). Range checks, the schedule's cron check,
-- and that users can't read or change either the settings or the record of which markets are stuck.
\set QUIET on
\pset tuples_only on
\pset format unaligned
reset role;

select t_eq('settlement cfg: the two numeric settings are int rows with explicit bounds, not public',
  (select count(*)::int from app_config where key in ('settlement_alert_repeat_minutes', 'settlement_stuck_after_minutes')
     and value_type = 'int' and min_value is not null and max_value is not null and not is_public), 2);
select t_eq('settlement cfg: seeded to hourly re-alerts and an 8 hour stuck limit, readable through config_int()',
  (select array[config_int('settlement_alert_repeat_minutes'), config_int('settlement_stuck_after_minutes')]), array[60, 480]);
select t_eq('settlement cfg: it runs every minute (STO-19)', (select value #>> '{}' from app_config where key = 'settlement_schedule_et'), '* * * * *');

select t_err('settlement cfg: re-alerting every minute is rejected (it would flood the channel)', $q$update app_config set value = '1' where key = 'settlement_alert_repeat_minutes'$q$, '%invalid config%');
select t_err('settlement cfg: re-alerting less than daily is rejected (a stuck market must not go quiet)', $q$update app_config set value = '1441' where key = 'settlement_alert_repeat_minutes'$q$, '%invalid config%');
select t_err('settlement cfg: a stuck limit under an hour is rejected (games run longer than that)', $q$update app_config set value = '59' where key = 'settlement_stuck_after_minutes'$q$, '%invalid config%');
select t_err('settlement cfg: a stuck limit over three days is rejected', $q$update app_config set value = '4321' where key = 'settlement_stuck_after_minutes'$q$, '%invalid config%');
select t_err('settlement cfg: a text value is rejected', $q$update app_config set value = '"hourly"' where key = 'settlement_alert_repeat_minutes'$q$, '%invalid config%');
select t_err('settlement cfg: a six-field schedule is rejected', $q$update app_config set value = '"* * * * * *"' where key = 'settlement_schedule_et'$q$, '%5-field cron%');

-- ---------------------------------------------------------------- the alert record
insert into teams (id, league, name, abbr) values (801, 'nba', 'A', 'AAA'), (802, 'nba', 'B', 'BBB');
insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at) values ('a9500000-0000-0000-0000-000000000001', 'nba', storyline_today(), 801, 802, now());
insert into markets (id, league, game_id, kind, title, status) values ('a9500000-0000-0000-0000-0000000000a1', 'nba', 'a9500000-0000-0000-0000-000000000001', 'game_winner', 'A to win', 'closed');
insert into settlement_alerts (market_id, problem) values ('a9500000-0000-0000-0000-0000000000a1', 'unrecognised_result');
select t_eq('settlement alerts: a stuck market is recorded with both dates set',
  (select (first_alerted_at is not null and last_alerted_at is not null) from settlement_alerts), true);
select t_err('settlement alerts: one row per market', $q$insert into settlement_alerts (market_id, problem) values ('a9500000-0000-0000-0000-0000000000a1', 'not_finalized')$q$, '%duplicate key%');
select t_err('settlement alerts: an unknown problem is rejected', $q$update settlement_alerts set problem = 'whatever'$q$, '%settlement_alerts_problem_check%');
select t_err('settlement alerts: a market that does not exist is rejected', $q$insert into settlement_alerts (market_id, problem) values (gen_random_uuid(), 'not_finalized')$q$, '%foreign key%');

set role anon;
select t_err('settlement alerts: anon can''t read which markets are stuck', $q$select * from settlement_alerts$q$, 'permission denied%');
select t_err('settlement alerts: anon can''t clear one', $q$delete from settlement_alerts$q$, 'permission denied%');
reset role;
set role authenticated;
select t_err('settlement alerts: a signed-in user can''t read which markets are stuck', $q$select * from settlement_alerts$q$, 'permission denied%');
select t_err('settlement alerts: a signed-in user can''t write one', $q$insert into settlement_alerts (market_id, problem) values ('a9500000-0000-0000-0000-0000000000a1', 'not_finalized')$q$, 'permission denied%');
reset role;
