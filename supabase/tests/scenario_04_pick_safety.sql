-- Pick safety (from an adversarial review): picks must stop when the GAME has started per ESPN,
-- not only when the clock passes the scheduled tip-off; and when Kalshi isn't trading the market.
\set QUIET on
\pset tuples_only on
\pset format unaligned
reset role;

insert into auth.users (id) values ('a4000000-0000-0000-0000-0000000000f1');
insert into players (id, league, full_name, team_id) values
  ('a4000000-0000-0000-0000-0000000000b1', 'nba', 'Early Starter',  1),
  ('a4000000-0000-0000-0000-0000000000b2', 'nba', 'Paused Market',  1),
  ('a4000000-0000-0000-0000-0000000000b3', 'nba', 'Normal Card',    2),
  ('a4000000-0000-0000-0000-0000000000b4', 'nba', 'In-Game Card',   2),
  ('a4000000-0000-0000-0000-0000000000b5', 'nba', 'Final Early',    1);
insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at, status) values
  -- ESPN says in progress, but the stored tip-off is still 2h away (early start / stale schedule)
  ('a4000000-0000-0000-0000-0000000000e1', 'nba', storyline_today(), 11, 12, now() + interval '2 hours', 'in_progress'),
  ('a4000000-0000-0000-0000-0000000000e2', 'nba', storyline_today(), 13, 14, now() + interval '6 hours', 'scheduled'),
  ('a4000000-0000-0000-0000-0000000000e3', 'nba', storyline_today(), 15, 16, now() + interval '6 hours', 'final');
insert into markets (id, league, game_id, kind, title, player_id, stat, strike,
                     yes_ask_cents, no_ask_cents, status, prices_updated_at) values
  (mid('A4-EARLY'),  'nba', 'a4000000-0000-0000-0000-0000000000e1', 'player_stat', 'Early Starter: 20+', 'a4000000-0000-0000-0000-0000000000b1', 'points', 20, 50, 51, 'open', now()),
  (mid('A4-PAUSED'), 'nba', 'a4000000-0000-0000-0000-0000000000e2', 'player_stat', 'Paused Market: 20+', 'a4000000-0000-0000-0000-0000000000b2', 'points', 20, 50, 51, 'closed', now()),
  (mid('A4-OK'),     'nba', 'a4000000-0000-0000-0000-0000000000e2', 'player_stat', 'Normal Card: 20+',   'a4000000-0000-0000-0000-0000000000b3', 'points', 20, 50, 51, 'open', now()),
  (mid('A4-INGAME'), 'nba', 'a4000000-0000-0000-0000-0000000000e1', 'player_stat', 'In-Game Card: 20+',  'a4000000-0000-0000-0000-0000000000b4', 'points', 20, 50, 51, 'open', now()),
  (mid('A4-FINAL'),  'nba', 'a4000000-0000-0000-0000-0000000000e3', 'player_stat', 'Final Early: 20+',   'a4000000-0000-0000-0000-0000000000b5', 'points', 20, 50, 51, 'open', now());
insert into cards (id, slate_date, sort_key, game_id, subject, player_id, market_id, blurb, locks_at) values
  ('a4000000-0000-0000-0000-0000000000c1', storyline_today(), 41, 'a4000000-0000-0000-0000-0000000000e1', 'player', 'a4000000-0000-0000-0000-0000000000b1', mid('A4-EARLY'),  'early', null),
  ('a4000000-0000-0000-0000-0000000000c2', storyline_today(), 42, 'a4000000-0000-0000-0000-0000000000e2', 'player', 'a4000000-0000-0000-0000-0000000000b2', mid('A4-PAUSED'), 'paused', null),
  ('a4000000-0000-0000-0000-0000000000c3', storyline_today(), 43, 'a4000000-0000-0000-0000-0000000000e2', 'player', 'a4000000-0000-0000-0000-0000000000b3', mid('A4-OK'),     'ok', null),
  -- An in-game card has its own lock time, so an in-progress game must NOT lock it.
  ('a4000000-0000-0000-0000-0000000000c4', storyline_today(), 44, 'a4000000-0000-0000-0000-0000000000e1', 'player', 'a4000000-0000-0000-0000-0000000000b4', mid('A4-INGAME'), 'in-game', now() + interval '1 hour'),
  ('a4000000-0000-0000-0000-0000000000c5', storyline_today(), 45, 'a4000000-0000-0000-0000-0000000000e3', 'player', 'a4000000-0000-0000-0000-0000000000b5', mid('A4-FINAL'),  'final', null);

select t_eq('safety: pre-game card on a game ESPN shows in progress is live, not open',
  (select state from card_feed where id = 'a4000000-0000-0000-0000-0000000000c1'), 'live'::card_state);
select t_eq('safety: card on a game ESPN shows final, with no result yet, is final_pending',
  (select state from card_feed where id = 'a4000000-0000-0000-0000-0000000000c5'), 'final_pending'::card_state);
select t_eq('safety: card whose market Kalshi is not trading is out',
  (select state from card_feed where id = 'a4000000-0000-0000-0000-0000000000c2'), 'out'::card_state);
select t_eq('safety: in-game card with its own lock time stays open while the game is on',
  (select state from card_feed where id = 'a4000000-0000-0000-0000-0000000000c4'), 'open'::card_state);

-- Review findings (PR A): final/canceled lock EVERY card, including in-game cards with their
-- own lock time; and the other game statuses behave as expected.
insert into players (id, league, full_name, team_id) values
  ('a4000000-0000-0000-0000-0000000000b6', 'nba', 'Canceled Game',  2),
  ('a4000000-0000-0000-0000-0000000000b7', 'nba', 'Postponed Game', 2),
  ('a4000000-0000-0000-0000-0000000000b8', 'nba', 'In-Game Final',  2);
insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at, status) values
  ('a4000000-0000-0000-0000-0000000000e4', 'nba', storyline_today(), 17, 18, now() + interval '6 hours', 'canceled'),
  ('a4000000-0000-0000-0000-0000000000e5', 'nba', storyline_today(), 19, 20, now() + interval '6 hours', 'postponed');
insert into markets (id, league, game_id, kind, title, player_id, stat, strike,
                     yes_ask_cents, no_ask_cents, status, prices_updated_at) values
  (mid('A4-CANCEL'), 'nba', 'a4000000-0000-0000-0000-0000000000e4', 'player_stat', 'x', 'a4000000-0000-0000-0000-0000000000b6', 'points', 20, 50, 51, 'open', now()),
  (mid('A4-POSTP'),  'nba', 'a4000000-0000-0000-0000-0000000000e5', 'player_stat', 'x', 'a4000000-0000-0000-0000-0000000000b7', 'points', 20, 50, 51, 'open', now()),
  (mid('A4-IGFIN'),  'nba', 'a4000000-0000-0000-0000-0000000000e3', 'player_stat', 'x', 'a4000000-0000-0000-0000-0000000000b8', 'points', 20, 50, 51, 'open', now());
insert into cards (id, slate_date, sort_key, game_id, subject, player_id, market_id, blurb, locks_at) values
  ('a4000000-0000-0000-0000-0000000000c6', storyline_today(), 46, 'a4000000-0000-0000-0000-0000000000e4', 'player', 'a4000000-0000-0000-0000-0000000000b6', mid('A4-CANCEL'), 'x', null),
  ('a4000000-0000-0000-0000-0000000000c7', storyline_today(), 47, 'a4000000-0000-0000-0000-0000000000e5', 'player', 'a4000000-0000-0000-0000-0000000000b7', mid('A4-POSTP'),  'x', null),
  ('a4000000-0000-0000-0000-0000000000c8', storyline_today(), 48, 'a4000000-0000-0000-0000-0000000000e3', 'player', 'a4000000-0000-0000-0000-0000000000b8', mid('A4-IGFIN'),  'x', now() + interval '1 hour');
select t_eq('safety: card on a canceled game is locked',
  (select state from card_feed where id = 'a4000000-0000-0000-0000-0000000000c6'), 'locked'::card_state);
select t_eq('safety: card on a postponed game (new tip-off ahead) stays open',
  (select state from card_feed where id = 'a4000000-0000-0000-0000-0000000000c7'), 'open'::card_state);
select t_eq('safety: in-game card on a final game is final_pending despite its later lock time',
  (select state from card_feed where id = 'a4000000-0000-0000-0000-0000000000c8'), 'final_pending'::card_state);

set role authenticated; select as_user('a4000000-0000-0000-0000-0000000000f1');
select create_profile('SafetyFan') \g /dev/null
select t_err('safety: no pick on a game ESPN shows in progress (before scheduled tip)',
  $q$select place_pick('a4000000-0000-0000-0000-0000000000c1', 'yes')$q$, 'card_not_open%');
select t_err('safety: no pick on a game ESPN shows final',
  $q$select place_pick('a4000000-0000-0000-0000-0000000000c5', 'yes')$q$, 'card_not_open:final_pending');
select t_err('safety: no pick on a market Kalshi is not trading',
  $q$select place_pick('a4000000-0000-0000-0000-0000000000c2', 'yes')$q$, 'card_not_open:out');
select t_eq('safety: a normal pre-game card still accepts picks',
  (select price_cents from place_pick('a4000000-0000-0000-0000-0000000000c3', 'yes')), 50::smallint);
select t_eq('safety: an in-game card accepts picks before its own lock time',
  (select price_cents from place_pick('a4000000-0000-0000-0000-0000000000c4', 'yes')), 50::smallint);
reset role;

-- ---------------------------------------------------------------- market status (ADR-021)
-- Cards follow our own market status, not a provider's words.
select t_eq('status: an open market keeps its card open',
  (select state::text from card_feed where market_id = mid('A4-OK')), 'open');
update markets set status = 'paused' where id = mid('A4-OK');
select t_eq('status: a paused market turns its card out',
  (select state::text from card_feed where market_id = mid('A4-OK')), 'out');
update markets set status = 'closed' where id = mid('A4-OK');
select t_eq('status: a closed market (result not final) turns its card out',
  (select state::text from card_feed where market_id = mid('A4-OK')), 'out');
update markets set status = 'settled' where id = mid('A4-OK');
select t_eq('status: a market the exchange settled, before our settlement has run, is out (no picks)',
  (select state::text from card_feed where market_id = mid('A4-OK')), 'out');
update markets set status = 'open' where id = mid('A4-OK');
select t_err('status: a provider''s own word can''t be stored',
  $q$update markets set status = 'active' where id = mid('A4-OK')$q$, '%invalid input value for enum market_status%');

-- STO-41: final_pending is "ESPN says final, no result yet". The market's own status doesn't matter
-- (Kalshi can stop trading before the game ends); only a result moves the card on.
update markets set status = 'closed' where id = mid('A4-FINAL');
select t_eq('final_pending: a closed market on a final game is still final_pending, not out',
  (select state::text from card_feed where market_id = mid('A4-FINAL')), 'final_pending');
update markets set result = 'yes' where id = mid('A4-FINAL');
select t_eq('final_pending: a result makes the card settled',
  (select state::text from card_feed where market_id = mid('A4-FINAL')), 'settled');
update markets set result = null, status = 'open' where id = mid('A4-FINAL');
select t_eq('final_pending: card_feed gives the price age the UI needs (prices_updated_at)',
  (select prices_updated_at is not null from card_feed where market_id = mid('A4-FINAL')), true);

-- The app reads the stale-price limit instead of hard-coding it; other settings stay private.
set role authenticated;
select t_eq('config: the app can read max_price_age_seconds',
  (select value::text from app_config where key = 'max_price_age_seconds'), '120');
select t_eq('config: a private setting stays unreadable by the app',
  (select count(*)::int from app_config where key = 'price_band_min'), 0);
reset role;

-- ---------------------------------------------------------------- STO-41 QA
-- Attacks the criterion "card_feed returns, per card: market status": the app must read the market's own status
-- (open/paused/closed/settled), not only the derived `state`. Name-agnostic: any column of type market_status.
set role authenticated; select as_user('a4000000-0000-0000-0000-0000000000f1');
select t_eq('card_feed: a signed-in user can read each card''s market status',
  (select count(*)::int from information_schema.columns
    where table_schema = 'public' and table_name = 'card_feed' and udt_name = 'market_status'), 1);
reset role;

-- Attacks the 2-minute stale-price rule at its edge: scenario_01 only tries a 10-minute-old price, which would
-- still pass with any threshold under 10 minutes. Relative to the setting, so it follows max_price_age_seconds.
update markets set prices_updated_at = now() - make_interval(secs => config_int('max_price_age_seconds') + 5)
 where id = mid('A4-POSTP');
set role authenticated; select as_user('a4000000-0000-0000-0000-0000000000f1');
select t_err('stale price: a price just past max_price_age_seconds pauses picks',
  $q$select place_pick('a4000000-0000-0000-0000-0000000000c7', 'yes')$q$, 'prices_stale');
reset role;
update markets set prices_updated_at = now() - make_interval(secs => config_int('max_price_age_seconds') - 5)
 where id = mid('A4-POSTP');
set role authenticated; select as_user('a4000000-0000-0000-0000-0000000000f1');
select t_eq('stale price: a price just inside max_price_age_seconds still takes a pick',
  (select price_cents from place_pick('a4000000-0000-0000-0000-0000000000c7', 'yes')), 50::smallint);
reset role;

-- Attacks the frontend's real read path: a user with a pick, through RLS (security_invoker), sees final_pending
-- once ESPN says final, even on an in-game card whose own lock time is still ahead.
update games set status = 'final' where id = 'a4000000-0000-0000-0000-0000000000e1';
set role authenticated; select as_user('a4000000-0000-0000-0000-0000000000f1');
select t_eq('final_pending: a user with a pick on the card sees final_pending',
  (select c.state::text from card_feed c join picks p on p.card_id = c.id
    where c.id = 'a4000000-0000-0000-0000-0000000000c4'), 'final_pending');
reset role;
update games set status = 'in_progress' where id = 'a4000000-0000-0000-0000-0000000000e1';

-- Attacks the lockdown the migration restates: signed-out visitors can't read card_feed, and making
-- max_price_age_seconds public opens it to signed-in users only.
set role anon;
select t_err('card_feed: a signed-out visitor cannot read it', $q$select * from card_feed$q$, 'permission denied%');
select t_err('config: a signed-out visitor cannot read max_price_age_seconds',
  $q$select value from app_config where key = 'max_price_age_seconds'$q$, 'permission denied%');
reset role;
