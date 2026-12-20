-- STO-254: live stats tables (ADR-029). Box scores are public to signed-in users; only the worker writes them.
\set QUIET on
\pset tuples_only on
\pset format unaligned
reset role;

insert into players (id, league, full_name, team_id) values ('ba000000-0000-0000-0000-0000000000b1', 'nba', 'Live One', 1);
insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at, status) values
  ('ba000000-0000-0000-0000-0000000000e1', 'nba', storyline_today() - 30, 23, 24, now() - interval '30 days', 'final');
insert into game_live (game_id, home_score, away_score, period, period_label, phase)
  values ('ba000000-0000-0000-0000-0000000000e1', 78, 74, 3, 'Q3', 'live');
insert into player_live (game_id, player_id, played, minutes, points)
  values ('ba000000-0000-0000-0000-0000000000e1', 'ba000000-0000-0000-0000-0000000000b1', true, 26, 18);

select t_err('live stats: made can''t exceed attempted', $q$insert into player_live (game_id, player_id, played, fg_made, fg_attempted)
  values ('ba000000-0000-0000-0000-0000000000e1', 'ba000000-0000-0000-0000-0000000000b1', true, 5, 4)$q$, '%');
select t_err('live stats: phase is live, break or final', $q$update game_live set phase = 'halftime'$q$, '%game_live_phase_check%');
-- Attacks STO-264: clock shapes the parser keeps but the integration tests never write must pass the column check, or that game's whole score write fails.
with w as (update game_live set clock = '12:00' where game_id = 'ba000000-0000-0000-0000-0000000000e1' returning clock) select t_eq('live stats: the clock column takes ESPN''s "12:00"', (select clock from w), '12:00');
with w as (update game_live set clock = '45.3' where game_id = 'ba000000-0000-0000-0000-0000000000e1' returning clock) select t_eq('live stats: the clock column takes ESPN''s "45.3"', (select clock from w), '45.3');
with w as (update game_live set clock = '0.0' where game_id = 'ba000000-0000-0000-0000-0000000000e1' returning clock) select t_eq('live stats: the clock column takes ESPN''s "0.0"', (select clock from w), '0.0');

set role authenticated; select as_user('ba000000-0000-0000-0000-0000000000a1');
select t_eq('live stats: a signed-in user reads the score', (select home_score || '-' || away_score || ' ' || period_label from game_live where game_id = 'ba000000-0000-0000-0000-0000000000e1'), '78-74 Q3');
select t_eq('live stats: a signed-in user reads a player''s line', (select points from player_live where player_id = 'ba000000-0000-0000-0000-0000000000b1'), 18::smallint);
select t_err('live stats: a user can''t change a score', $q$update game_live set home_score = 0$q$, 'permission denied%');
select t_err('live stats: a user can''t add a score', $q$insert into game_live (game_id, home_score, away_score, period_label, phase) values ('ba000000-0000-0000-0000-0000000000e1', 1, 1, 'Q1', 'live')$q$, 'permission denied%');
select t_err('live stats: a user can''t change a player''s line', $q$update player_live set points = 99$q$, 'permission denied%');
select t_err('live stats: a user can''t delete a player''s line', $q$delete from player_live$q$, 'permission denied%');
reset role;

set role anon;
select t_err('live stats: anon can''t read scores', $q$select * from game_live$q$, 'permission denied%');
select t_err('live stats: anon can''t read player lines', $q$select * from player_live$q$, 'permission denied%');
reset role;

select t_eq('live stats: both tables are on the Realtime publication',
  (select string_agg(tablename, ',' order by tablename) from pg_publication_tables where pubname = 'supabase_realtime' and tablename in ('game_live', 'player_live')),
  'game_live,player_live');
select t_eq('live stats: the flag ships off and is visible to the app',
  (select enabled::text || ',' || is_public::text from feature_flags where key = 'live_stats'), 'false,true');
