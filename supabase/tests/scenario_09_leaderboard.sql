-- STO-236: the Return leaderboard. Ranks by settled net, lists only users with a won or lost pick, shares ranks on
-- ties, and exposes nothing but rank, name and Return. Earlier scenarios leave their own settled picks behind, so these
-- users get Returns far above theirs and the checks look only at the Lb_ names.
\set QUIET on
\pset tuples_only on
\pset format unaligned
reset role;

insert into players (id, league, full_name, team_id) values
  ('b9000000-0000-0000-0000-0000000000b1', 'nba', 'Board One', 1),
  ('b9000000-0000-0000-0000-0000000000b2', 'nba', 'Board Two', 2);
insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at, status) values
  ('b9000000-0000-0000-0000-0000000000e1', 'nba', storyline_today() - 1, 21, 22, now() - interval '1 day', 'final');
insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at) values
  (mid('A9-ONE'), 'nba', 'b9000000-0000-0000-0000-0000000000e1', 'player_stat', 'Board One: 20+', 'b9000000-0000-0000-0000-0000000000b1', 'points', 20, 50, 51, 'open', now()),
  (mid('A9-TWO'), 'nba', 'b9000000-0000-0000-0000-0000000000e1', 'player_stat', 'Board Two: 20+', 'b9000000-0000-0000-0000-0000000000b2', 'points', 20, 50, 51, 'open', now());
insert into cards (id, slate_date, sort_key, game_id, subject, player_id, market_id, blurb, locks_at) values
  ('b9000000-0000-0000-0000-0000000000c1', storyline_today() - 1, 91, 'b9000000-0000-0000-0000-0000000000e1', 'player', 'b9000000-0000-0000-0000-0000000000b1', mid('A9-ONE'), 'one', null),
  ('b9000000-0000-0000-0000-0000000000c2', storyline_today() - 1, 92, 'b9000000-0000-0000-0000-0000000000e1', 'player', 'b9000000-0000-0000-0000-0000000000b2', mid('A9-TWO'), 'two', null);

-- Users: profiles made the normal way (wallet + starting balance), picks written directly with their settled outcome.
create function pg_temp.lb_user(p_id uuid, p_name text) returns void language plpgsql as $$
begin
  insert into auth.users (id) values (p_id);
  perform as_user(p_id::text);
  perform create_profile(p_name);
end $$;
create function pg_temp.lb_pick(p_user uuid, p_card text, p_status pick_status, p_stake int, p_payout int, p_credit boolean default false)
returns void language plpgsql as $$
declare v_wallet uuid; v_credit uuid;
begin
  select id into v_wallet from wallets where user_id = p_user and kind = 'main';
  if p_credit then
    insert into pick_credits (wallet_id, amount_cents, reason) values (v_wallet, p_stake, 'test') returning id into v_credit;
  end if;
  insert into picks (user_id, wallet_id, card_id, market_id, side, price_cents, stake_cents, contracts, credit_id, status, payout_cents, settled_at)
  values (p_user, v_wallet, ('b9000000-0000-0000-0000-0000000000' || p_card)::uuid,
          case p_card when 'c1' then mid('A9-ONE') else mid('A9-TWO') end,
          'yes', 50, p_stake, p_stake / 50.0, v_credit, p_status, p_payout,
          case when p_status = 'open' then null else now() end);
end $$;

select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a1', 'Lb_Delta');
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a2', 'Lb_Bravo');
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a3', 'Lb_Alpha');
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a4', 'Lb_Charlie');
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a5', 'Lb_Echo');
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a6', 'Lb_Fox');

-- Delta: a free-credit win. No cash was staked, so the whole payout is Return: +$3,000.
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a1', 'c1', 'won', 200000, 300000, true);
-- Bravo and Alpha tie at +$2,000.
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a2', 'c1', 'won', 200000, 400000);
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a3', 'c1', 'won', 100000, 300000);
-- Charlie: a win (+$1,500) and a lost pick (-$500) net +$1,000; a refunded void adds nothing.
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a4', 'c1', 'won', 150000, 300000);
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a4', 'c2', 'lost', 50000, 0);
-- Echo: only a void. Fox: only an open pick. Neither is on the board yet.
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a5', 'c1', 'void', 500, 500);
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a6', 'c1', 'open', 500, null);

-- ---------------------------------------------------------------- what a signed-in user sees
set role authenticated; select as_user('b9000000-0000-0000-0000-0000000000a4');
select t_eq('leaderboard: ranked by Return, ties share a rank and sort by name, a free-credit win counts its payout only',
  (select string_agg(rank || ':' || display_name || ':' || return_cents, ',' order by rank, lower(display_name))
   from leaderboard_return() where display_name like 'Lb\_%'),
  '1:Lb_Delta:300000,2:Lb_Alpha:200000,2:Lb_Bravo:200000,4:Lb_Charlie:100000');
select t_eq('leaderboard: rows come back in rank order, names A-Z within a tie',
  (select string_agg(display_name, ',') from (select display_name from leaderboard_return() where display_name like 'Lb\_%') t),
  'Lb_Delta,Lb_Alpha,Lb_Bravo,Lb_Charlie');
select t_eq('leaderboard: a void-only user and an open-only user are not listed',
  (select count(*)::int from leaderboard_return() where display_name in ('Lb_Echo', 'Lb_Fox')), 0);
select t_eq('leaderboard: only the caller''s row is marked as theirs',
  (select string_agg(display_name, ',') from leaderboard_return() where is_me), 'Lb_Charlie');
select t_eq('leaderboard: the caller''s row says how far behind the next rank up they are',
  (select (behind_rank, behind_cents)::text from leaderboard_return() where is_me), '(2,100000)');
select t_eq('leaderboard: other users'' rows carry no gap',
  (select count(*)::int from leaderboard_return() where not is_me and (behind_rank is not null or behind_cents is not null)), 0);


-- ---------------------------------------------------------------- Wins and Volume (STO-267)
-- Earlier scenarios' users may hold more wins or volume than the Lb_ users, so these check values and shared ranks only.
select t_eq('leaderboard wins: counts won picks; a loss lists you but adds nothing (Charlie 1-1 has 1)',
  (select string_agg(display_name || ':' || value, ',' order by lower(display_name))
   from leaderboard('wins') where display_name like 'Lb\_%'),
  'Lb_Alpha:1,Lb_Bravo:1,Lb_Charlie:1,Lb_Delta:1');
select t_eq('leaderboard wins: equal wins share one rank',
  (select count(distinct rank)::int from leaderboard('wins') where display_name like 'Lb\_%'), 1);
select t_eq('leaderboard volume: sums settled stakes, a free-credit stake included (Delta) and a loss included (Charlie)',
  (select string_agg(display_name || ':' || value, ',' order by lower(display_name))
   from leaderboard('volume') where display_name like 'Lb\_%'),
  'Lb_Alpha:100000,Lb_Bravo:200000,Lb_Charlie:200000,Lb_Delta:200000');
select t_eq('leaderboard volume: equal volume shares a rank',
  (select count(distinct rank)::int from leaderboard('volume') where display_name in ('Lb_Bravo', 'Lb_Charlie', 'Lb_Delta')), 1);
select t_eq('leaderboard volume: less volume ranks below',
  (select a.rank > b.rank from leaderboard('volume') a, leaderboard('volume') b
   where a.display_name = 'Lb_Alpha' and b.display_name = 'Lb_Bravo'), true);
select t_eq('leaderboard wins/volume: the same users are listed as on Return',
  (select count(*)::int from (select display_name from leaderboard('wins') except select display_name from leaderboard_return()) d)
  + (select count(*)::int from (select display_name from leaderboard('volume') except select display_name from leaderboard_return()) d), 0);
select t_eq('leaderboard: leaderboard_return() is leaderboard(''return'')',
  (select count(*)::int from (select * from leaderboard_return() except select * from leaderboard('return')) d), 0);
select t_err('leaderboard: an unknown category is an error, not an empty board',
  $q$select * from leaderboard('streaks')$q$, 'unknown leaderboard category%');

select as_user('b9000000-0000-0000-0000-0000000000a2');
select t_eq('leaderboard: a tie is not "ahead": Bravo, tied at #2, is behind #1',
  (select (behind_rank, behind_cents)::text from leaderboard_return() where is_me), '(1,100000)');
select as_user('b9000000-0000-0000-0000-0000000000a1');
select t_eq('leaderboard: #1 is behind nobody',
  (select (behind_rank, behind_cents)::text from leaderboard_return() where is_me), '(,)');
select as_user('b9000000-0000-0000-0000-0000000000a5');
select t_eq('leaderboard: an unlisted caller has no row of their own (the app says they join once a pick wins or loses)',
  (select count(*)::int from leaderboard_return() where is_me), 0);

-- attacks the Wins/Volume pinned-row gap: for each caller and category, behind_* must point at the nearest strictly
-- higher number on the board (a tie is not "ahead"), in the category's own unit, or be null at the top
create function pg_temp.lb_gap_ok(p_category text) returns boolean language sql as $$
  with b as (select * from leaderboard(p_category)), me as (select * from b where is_me),
  want as (select b.rank, b.value - me.value as gap from b, me where b.value > me.value order by b.value asc limit 1)
  select (select (behind_rank, behind_value)::text from me) = coalesce((select (w.rank, w.gap)::text from want w), '(,)')
     and exists (select 1 from me)
$$;
select as_user('b9000000-0000-0000-0000-0000000000a3');
select t_eq('leaderboard wins/volume: Alpha''s gap is the nearest higher number, in wins and in cents',
  pg_temp.lb_gap_ok('wins') and pg_temp.lb_gap_ok('volume'), true);
select as_user('b9000000-0000-0000-0000-0000000000a2');
select t_eq('leaderboard wins/volume: Bravo, tied with others, gets the gap to the next higher number, not to a tie',
  pg_temp.lb_gap_ok('wins') and pg_temp.lb_gap_ok('volume'), true);
-- attacks privacy: only the caller's own gap may leave the function, on every category
select t_eq('leaderboard wins/volume: other users'' rows carry no gap',
  (select count(*)::int from leaderboard('wins') where not is_me and (behind_rank is not null or behind_value is not null))
  + (select count(*)::int from leaderboard('volume') where not is_me and (behind_rank is not null or behind_value is not null)), 0);
-- attacks the approved "settled" rule and pick privacy: an open pick must not move Wins or Volume (the board would
-- otherwise reveal a user's pending picks the moment they're placed)
reset role;
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a3', 'c2', 'open', 500, null);
set role authenticated; select as_user('b9000000-0000-0000-0000-0000000000a3');
select t_eq('leaderboard wins/volume: an open pick adds nothing to Wins or Volume (Alpha stays 1 win, $1,000)',
  (select w.value || ':' || v.value from leaderboard('wins') w, leaderboard('volume') v
   where w.display_name = 'Lb_Alpha' and v.display_name = 'Lb_Alpha'), '1:100000');
reset role;
delete from picks where user_id = 'b9000000-0000-0000-0000-0000000000a3' and status = 'open';
set role authenticated;

-- ---------------------------------------------------------------- privacy: rank, name and Return only
reset role;
select t_eq('leaderboard: returns only rank, name, Return and the caller''s own gap (no user id, balance, picks or record)',
  pg_get_function_result('leaderboard_return'::regproc),
  'TABLE(rank integer, display_name text, return_cents integer, is_me boolean, behind_rank integer, behind_cents integer)');
select t_eq('leaderboard(category): returns only rank, name, the number and the caller''s own gap',
  pg_get_function_result('leaderboard(text)'::regprocedure),
  'TABLE(rank integer, display_name text, value integer, is_me boolean, behind_rank integer, behind_value integer)');
set role authenticated; select as_user('b9000000-0000-0000-0000-0000000000a4');
select t_eq('leaderboard: users still can''t read anyone else''s picks directly',
  (select count(*)::int from picks where user_id <> 'b9000000-0000-0000-0000-0000000000a4'), 0);
reset role;
set role anon;
select t_err('leaderboard: anon can''t call it', $q$select * from leaderboard_return()$q$, 'permission denied%');
select t_err('leaderboard: anon can''t call the category board either', $q$select * from leaderboard('wins')$q$, 'permission denied%');
reset role;

-- ---------------------------------------------------------------- the size cap keeps the caller's own row
update app_config set value = '10' where key = 'leaderboard_size';
select pg_temp.lb_user(('b9000000-0000-0000-0000-0000000001' || lpad(i::text, 2, '0'))::uuid, 'Lb_Fill' || i)
from generate_series(1, 10) i;
select pg_temp.lb_pick(('b9000000-0000-0000-0000-0000000001' || lpad(i::text, 2, '0'))::uuid, 'c1', 'won', 1000, 50000 + i)
from generate_series(1, 10) i;
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a7', 'Lb_Golf');
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a7', 'c1', 'lost', 100000, 0);
set role authenticated; select as_user('b9000000-0000-0000-0000-0000000000a7');
select t_eq('leaderboard: shows at most leaderboard_size ranks',
  (select max(rank) <= 10 from leaderboard_return() where not is_me), true);
select t_eq('leaderboard: the caller below the cutoff still gets their own row, last',
  (select display_name || ':' || (rank > 10) from leaderboard_return() order by rank desc limit 1), 'Lb_Golf:true');
-- attacks the cutoff: a user tied with rank 10 must be kept, not cut at exactly ten rows
reset role;
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a9', 'Lb_India');
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a9', 'c1', 'won', 1000,
  (select return_cents + 1000 from leaderboard_return() where rank = 10 limit 1));
set role authenticated; select as_user('b9000000-0000-0000-0000-0000000000a7');
select t_eq('leaderboard: everyone tied at the cutoff rank is kept',
  (select count(*) >= 2 from leaderboard_return() where rank = 10 and not is_me), true);
reset role;
update app_config set value = '100' where key = 'leaderboard_size';

-- ---------------------------------------------------------------- free credits: qualification is by status, not by net
-- Attacks Return parity and the listing rule with the rows settle_market writes for free credits (lost and void both pay 0):
-- the Picks tab shows this user 0-1 with a $0 Return, so the board must list them at $0, not drop them for a zero net.
select pg_temp.lb_user('b9000000-0000-0000-0000-0000000000a8', 'Lb_Hotel');
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a8', 'c1', 'lost', 5000, 0, true);
select pg_temp.lb_pick('b9000000-0000-0000-0000-0000000000a8', 'c2', 'void', 5000, 0, true);
set role authenticated; select as_user('b9000000-0000-0000-0000-0000000000a8');
select t_eq('leaderboard: a free-credit loss lists you at $0 Return; a free-credit void adds nothing',
  (select return_cents || ':' || is_me from leaderboard_return() where display_name = 'Lb_Hotel'), '0:true');
select t_eq('leaderboard: a free-credit loss and void count toward Volume, not Wins',
  (select w.value || ':' || v.value from leaderboard('wins') w, leaderboard('volume') v
   where w.display_name = 'Lb_Hotel' and v.display_name = 'Lb_Hotel'), '0:10000');
reset role;

-- attacks a call with no user id: is_me must be false, not null, so the app never has to guess
select as_user('');
select t_eq('leaderboard: with no signed-in user, no row is the caller''s (false, never null)',
  (select bool_and(is_me is false) from leaderboard_return()), true);
