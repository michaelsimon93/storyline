-- STO-22: the daily claim. Once per storyline day, never on the sign-up day, can't be taken twice or written directly.
\set QUIET on
\pset tuples_only on
\pset format unaligned
reset role;

insert into auth.users (id) values
  ('a8000000-0000-0000-0000-0000000000a1'), ('a8000000-0000-0000-0000-0000000000a2'),
  ('a8000000-0000-0000-0000-0000000000a3'), ('a8000000-0000-0000-0000-0000000000a4'),
  ('a8000000-0000-0000-0000-0000000000a5');

-- ---------------------------------------------------------------- the day boundary (DST-safe)
select t_eq('claim day: ends at 03:00 ET next day (winter, UTC-5)',
  storyline_day_ends_at('2026-12-09'), '2026-12-10 08:00:00+00'::timestamptz);
select t_eq('claim day: ends at 03:00 ET on the spring-forward day (UTC-4)',
  storyline_day_ends_at('2026-03-07'), '2026-03-08 07:00:00+00'::timestamptz);
select t_eq('claim day: the end instant is the next storyline day',
  storyline_day(storyline_day_ends_at('2026-11-01')), '2026-11-02'::date);
select t_eq('claim day: one microsecond earlier is still the same day',
  storyline_day(storyline_day_ends_at('2026-11-01') - interval '1 microsecond'), '2026-11-01'::date);

-- attacks the fall-back day (25 hours long): the offer must still end at 03:00 EST, not 02:00 or 04:00
select t_eq('claim day: ends at 03:00 ET the morning clocks fall back (UTC-5), so that day is 25 hours long',
  (storyline_day_ends_at('2026-10-31'), extract(epoch from storyline_day_ends_at('2026-10-31') - storyline_day_ends_at('2026-10-30'))::int / 3600)::text,
  ('2026-11-01 08:00:00+00'::timestamptz, 25)::text);

select t_eq('claim day: storyline_day() still rolls over at 03:00 ET after moving the hour into storyline_rollover()',
  storyline_day('2026-12-10 07:59:59+00'), '2026-12-09'::date);
set role authenticated;
select t_eq('claim day: a signed-in user can still call storyline_today() (the app reads the date this way)',
  storyline_today(), storyline_day(now()));
reset role;

-- ---------------------------------------------------------------- sign-up day: no claim
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a1');
select create_profile('Claimer_One') \g /dev/null
select t_eq('claim: not claimable on the sign-up day', (select claimable from claim_status()), false);
select t_eq('claim: sign-up day has its own reason', (select reason from claim_status()), 'signup_day');
select t_err('claim: collecting on the sign-up day is refused', $q$select claim_daily()$q$, 'claim_signup_day');
select t_eq('claim: refused claim wrote no ledger row',
  (select count(*)::int from ledger_entries where type = 'daily_grant'), 0);

-- ---------------------------------------------------------------- the next day: claim once
reset role;
update profiles set created_at = now() - interval '1 day' where user_id = 'a8000000-0000-0000-0000-0000000000a1';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a1');
select t_eq('claim: claimable the day after sign-up', (select claimable from claim_status()), true);
select t_eq('claim: reason is available', (select reason from claim_status()), 'available');
select t_eq('claim: status carries the wheel''s amounts, smallest first (STO-247)',
  (select wheel_cents from claim_status()), array[500, 1000, 1500, 2500, 5000, 10000]);
reset role;  -- the helper itself isn't granted to users; auth.uid() still reads the same session
select t_eq('claim: offer expires at the next rollover',
  (select expires_at from claim_status()), storyline_day_ends_at(storyline_today()));
set role authenticated;
create temp table spin_result as select * from claim_daily();
select t_eq('claim: collecting returns a wheel amount and the new balance',
  (select amount_cents = any (array[500, 1000, 1500, 2500, 5000, 10000]) and balance_cents = 10000 + amount_cents
   from spin_result), true);
select t_err('claim: a second collect the same day is refused', $q$select claim_daily()$q$, 'already_claimed');
select t_eq('claim: still one ledger row, dated today',
  (select string_agg(grant_date::text || ':' || amount_cents, ',') from ledger_entries where type = 'daily_grant'),
  storyline_today()::text || ':' || (select amount_cents from spin_result));
select t_eq('claim: balance counted the grant once',
  (select balance_cents from wallet_balances where user_id = 'a8000000-0000-0000-0000-0000000000a1'),
  10000 + (select amount_cents from spin_result));
select t_eq('claim: status shows claimed', (select (claimable, reason, claimed_today)::text from claim_status()), '(f,claimed,t)');
reset role;
select t_eq('claim: grant_claimed logged once, in the same transaction',
  (select count(*)::int from events where user_id = 'a8000000-0000-0000-0000-0000000000a1' and event = 'grant_claimed'), 1);

-- ---------------------------------------------------------------- yesterday's claim doesn't block today's
-- (and an unclaimed yesterday can't be collected now: claim_daily only ever writes today's grant_date)
insert into ledger_entries (user_id, wallet_id, type, amount_cents, grant_date)
select user_id, id, 'daily_grant', 1000, storyline_today() - 1 from wallets where user_id = 'a8000000-0000-0000-0000-0000000000a1';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a2');
select create_profile('Claimer_Two') \g /dev/null
reset role;
insert into ledger_entries (user_id, wallet_id, type, amount_cents, grant_date)
select user_id, id, 'daily_grant', 1000, storyline_today() - 1 from wallets where user_id = 'a8000000-0000-0000-0000-0000000000a2';
update profiles set created_at = now() - interval '3 days' where user_id = 'a8000000-0000-0000-0000-0000000000a2';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a2');
select t_eq('claim: yesterday''s grant doesn''t block today''s', (select claimable from claim_status()), true);
select claim_daily() \g /dev/null
select t_eq('claim: today''s grant is dated today',
  (select max(grant_date) from ledger_entries where type = 'daily_grant' and user_id = auth.uid()), storyline_today());

-- ---------------------------------------------------------------- sign-up day is the storyline day, not the calendar day
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a3');
select create_profile('Claimer_Three') \g /dev/null
reset role;
update profiles set created_at = storyline_day_ends_at(storyline_today() - 1) - interval '1 minute'
  where user_id = 'a8000000-0000-0000-0000-0000000000a3';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a3');
select t_eq('claim: signed up a minute before the rollover = yesterday, so claimable', (select claimable from claim_status()), true);
reset role;
update profiles set created_at = storyline_day_ends_at(storyline_today() - 1) + interval '1 minute'
  where user_id = 'a8000000-0000-0000-0000-0000000000a3';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a3');
select t_eq('claim: signed up a minute after the rollover = today, so not claimable', (select reason from claim_status()), 'signup_day');

-- ---------------------------------------------------------------- the once-a-day modal
select t_eq('modal: not shown yet today', (select modal_shown_today from claim_status()), false);
select log_claim_modal('claim_modal_shown') \g /dev/null
select t_eq('modal: shown today after logging it', (select modal_shown_today from claim_status()), true);
select t_err('modal: only the two modal events can be logged this way',
  $q$select log_claim_modal('grant_claimed')$q$, 'invalid_event');
reset role;
update events set created_at = storyline_day_ends_at(storyline_today() - 1) - interval '1 minute'
  where user_id = 'a8000000-0000-0000-0000-0000000000a3' and event = 'claim_modal_shown';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a3');
select t_eq('modal: a showing before today''s rollover doesn''t count', (select modal_shown_today from claim_status()), false);

-- ---------------------------------------------------------------- can't do it
select as_user('a8000000-0000-0000-0000-0000000000a4');
select t_eq('claim: no profile yet = no status row', (select count(*)::int from claim_status()), 0);
select t_err('claim: no profile yet = no_profile', $q$select claim_daily()$q$, 'no_profile');
select t_err('modal: no profile yet = a named error, not a raw foreign-key one', $q$select log_claim_modal('claim_modal_shown')$q$, 'no_profile');
select as_user('a8000000-0000-0000-0000-0000000000a2');
select t_err('claim: a user can''t write a daily_grant row directly',
  $q$insert into ledger_entries (user_id, wallet_id, type, amount_cents, grant_date)
     select user_id, id, 'daily_grant', 1000, storyline_today() + 1 from wallets$q$, '%permission denied%');
select t_err('claim: a user can''t call the day-end helper directly',
  $q$select storyline_day_ends_at(current_date)$q$, '%permission denied%');
select as_user('');
select t_err('claim: signed out = not authenticated', $q$select claim_daily()$q$, 'not_authenticated');
reset role;
set role anon;
select t_err('claim: anon can''t collect', $q$select claim_daily()$q$, '%permission denied%');
select t_err('claim: anon can''t read status', $q$select * from claim_status()$q$, '%permission denied%');
reset role;

-- ---------------------------------------------------------------- qa: more of the rules
-- attacks the "including days with no games" rule: the claim must not depend on today's slate
reset role;
begin;
update games set slate_date = slate_date - 4000 where slate_date = storyline_today();
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a5');
select create_profile('Claimer_Five') \g /dev/null
reset role;
update profiles set created_at = now() - interval '3 days' where user_id = 'a8000000-0000-0000-0000-0000000000a5';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a5');
select t_eq('claim: claimable and collectable on a day with no games',
  ((select count(*) from games where slate_date = storyline_today()) = 0
   and (select claimable from claim_status()) and (select amount_cents from claim_daily()) > 0), true);
reset role;
rollback;

-- attacks expiry: a user who skipped past days gets today's $10 only; missed days are never back-filled
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a5');
select create_profile('Claimer_Five') \g /dev/null
reset role;
update profiles set created_at = now() - interval '5 days' where user_id = 'a8000000-0000-0000-0000-0000000000a5';
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a5');
select claim_daily() \g /dev/null
select t_eq('claim: after skipped days, one grant, dated today (unclaimed days expired)',
  (select string_agg(grant_date::text, ',') from ledger_entries where type = 'daily_grant'), storyline_today()::text);
select t_eq('claim: status grant_date is today''s storyline day', (select grant_date from claim_status()), storyline_today());

-- attacks the sign-up-day rule from the client: a user can't backdate their own profile to claim on day one
select t_err('claim: a user can''t backdate profiles.created_at',
  $q$update profiles set created_at = now() - interval '2 days' where user_id = auth.uid()$q$, '%permission denied%');

-- attacks the "Not now" event: claim_modal_dismissed must be loggable and must not count as a showing
select log_claim_modal('claim_modal_dismissed') \g /dev/null
reset role;
select t_eq('modal: claim_modal_dismissed is logged with today''s storyline day',
  (select count(*)::int from events where user_id = 'a8000000-0000-0000-0000-0000000000a5'
     and event = 'claim_modal_dismissed' and props->>'grant_date' = storyline_today()::text), 1);
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a5');
select t_eq('modal: a dismissal alone doesn''t mark the modal shown', (select modal_shown_today from claim_status()), false);

-- attacks cross-user leakage in the definer function: another user's showing must not hide my modal
select as_user('a8000000-0000-0000-0000-0000000000a3');
select log_claim_modal('claim_modal_shown') \g /dev/null
select as_user('a8000000-0000-0000-0000-0000000000a5');
select t_eq('modal: another user''s showing doesn''t count as mine', (select modal_shown_today from claim_status()), false);

-- attacks the grants on log_claim_modal: signed out and anon can't write modal events
select as_user('');
select t_err('modal: signed out = not authenticated', $q$select log_claim_modal('claim_modal_shown')$q$, 'not_authenticated');
reset role;
set role anon;
select t_err('modal: anon can''t log modal events', $q$select log_claim_modal('claim_modal_shown')$q$, '%permission denied%');
reset role;

-- ---------------------------------------------------------------- the spin (STO-247, ADR-028)
-- the pick at its exact edges: base weights 60/22/9/5/3/1, walked smallest first
select t_eq('spin: weighted pick at each edge',
  (select string_agg(claim_spin_pick('base', r)::text, ',' order by r)
   from unnest(array[0, 0.5999, 0.60, 0.8199, 0.82, 0.9099, 0.91, 0.9599, 0.96, 0.9899, 0.99, 0.999999]::float8[]) r),
  '500,500,1000,1000,1500,1500,2500,2500,5000,5000,10000,10000');
select t_err('spin: a roll of 1 is refused', $q$select claim_spin_pick('base', 1)$q$, 'invalid_roll');
select t_err('spin: a negative roll is refused', $q$select claim_spin_pick('base', -0.1)$q$, 'invalid_roll');
select t_err('spin: a null roll is refused', $q$select claim_spin_pick('base', null)$q$, 'invalid_roll');
select t_err('spin: a tier with no odds is a named error, not a null payout', $q$select claim_spin_pick('gold', 0.5)$q$, 'no_spin_odds');

-- the real roll lands near the weights (100k draws; every share within 1 point, about 4.5 standard errors at $5)
select t_eq('spin: 100k real rolls land within a point of every weight',
  (select bool_and(abs(d.share - o.weight / 100.0) < 0.01) and count(*) = 6
   from (select amount, count(*)::numeric / 100000 as share
         from (select claim_spin_pick('base', claim_spin_roll()) as amount from generate_series(1, 100000)) x group by amount) d
   join claim_spin_odds o on o.tier = 'base' and o.amount_cents = d.amount), true);

-- the roll itself (qa, PR 148 round 2): in [0, 1), a fresh value per call within one statement, and none of its 52 bits
-- fixed (taking the UUID's version nibble would pin 4 of them, e.g. the low 4 bits always 0100)
select t_eq('spin: 2000 rolls in one statement are all in [0, 1) and all distinct',
  (select bool_and(r >= 0 and r < 1) and count(distinct r) = 2000
   from (select claim_spin_roll() as r from generate_series(1, 2000)) x), true);
select t_eq('spin: every one of the roll''s 52 bits is sometimes 0 and sometimes 1',
  (select count(*)::int from (
     select b from (select (claim_spin_roll() * 4503599627370496)::bigint as v from generate_series(1, 2000)) x,
       generate_series(0, 51) b
     group by b having bool_or((v >> b) & 1 = 1) and bool_or((v >> b) & 1 = 0)) y), 52);
select t_eq('spin: the largest possible roll is still below 1',
  ('x' || repeat('f', 13))::bit(52)::bigint / 4503599627370496.0 < 1, true);

-- the odds table is the source: retune it and both the wheel and the payout follow, no app change
begin;
delete from claim_spin_odds where tier = 'base' and amount_cents <> 2500;
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a3');
reset role;
update profiles set created_at = now() - interval '2 days' where user_id = 'a8000000-0000-0000-0000-0000000000a3';
set role authenticated;
select t_eq('spin: the wheel shows what the table holds', (select wheel_cents from claim_status()), array[2500]);
select t_eq('spin: the payout comes from the table', (select amount_cents from claim_daily()), 2500);
reset role;
select t_eq('spin: grant_claimed records the amount paid and the tier, matching the ledger',
  (select (e.props->>'amount_cents')::int = l.amount_cents and e.props->>'tier' = 'base'
   from events e join ledger_entries l on l.user_id = e.user_id and l.type = 'daily_grant' and l.grant_date = storyline_today()
   where e.user_id = 'a8000000-0000-0000-0000-0000000000a3' and e.event = 'grant_claimed'), true);
select t_eq('spin: odds changes are audited',
  (select count(*)::int from config_audit where target = 'spin_odds' and key like 'base:%' and new_value is null), 5);
rollback;

-- bad odds can't be written, even by the owner
select t_err('spin: a zero weight is rejected', $q$insert into claim_spin_odds values ('base_x', 700, 0)$q$, '%check constraint%');
select t_err('spin: a zero amount is rejected', $q$insert into claim_spin_odds values ('base_x', 0, 5)$q$, '%check constraint%');

-- can't do it: users never touch the odds or the pick directly
set role authenticated; select as_user('a8000000-0000-0000-0000-0000000000a2');
select t_err('spin: a user can''t read the odds', $q$select * from claim_spin_odds$q$, '%permission denied%');
select t_err('spin: a user can''t rewrite the odds',
  $q$update claim_spin_odds set weight = 1000 where amount_cents = 10000$q$, '%permission denied%');
select t_err('spin: a user can''t roll their own pick', $q$select claim_spin_pick('base', 0.999)$q$, '%permission denied%');
select t_err('spin: a user can''t pick their tier', $q$select claim_spin_tier(auth.uid())$q$, '%permission denied%');
select t_err('spin: a user can''t call the roll directly', $q$select claim_spin_roll()$q$, '%permission denied%');
reset role;
set role anon;
select t_err('spin: anon can''t read the odds', $q$select * from claim_spin_odds$q$, '%permission denied%');
reset role;

-- attacks claim_daily's wiring to the pick: a constant roll (e.g. always $5) would pass every test above, which roll
-- claim_spin_pick directly or retune the table to one amount. 200 real claims must pay more than one wheel amount.
begin;
do $$
declare i int; v_uid uuid;
begin
  for i in 1..200 loop
    v_uid := ('a8100000-0000-0000-0000-' || lpad(i::text, 12, '0'))::uuid;
    insert into auth.users (id) values (v_uid);
    perform as_user(v_uid::text);
    perform create_profile('Spinner_' || i);
    update profiles set created_at = now() - interval '2 days' where user_id = v_uid;
    perform claim_daily();
  end loop;
  perform as_user('');
end $$;
select t_eq('spin: 200 real claims pay more than one amount, every one from the wheel',
  (select count(distinct l.amount_cents) > 1
          and bool_and(l.amount_cents in (select amount_cents from claim_spin_odds where tier = 'base'))
          and count(*) = 200
   from ledger_entries l where l.type = 'daily_grant' and l.user_id::text like 'a8100000-%'), true);
rollback;

-- attacks "a user can't steer the server's generator" (ADR-028): a signed-in session that can call setseed() before
-- claim_daily() picks its own roll (setseed(0.059) pays $100 every time on PG16). 30 users seeding alike must not all
-- be paid the same. Holds whether the fix revokes setseed or rolls from a source setseed can't touch.
begin;
insert into auth.users (id) select ('a8200000-0000-0000-0000-' || lpad(g::text, 12, '0'))::uuid from generate_series(1, 30) g;
do $$ begin
  for g in 1..30 loop
    perform as_user('a8200000-0000-0000-0000-' || lpad(g::text, 12, '0'));
    perform create_profile('Seeder_' || g);
  end loop;
end $$;
update profiles set created_at = now() - interval '2 days' where user_id::text like 'a8200000-%';
set role authenticated;
do $$ begin
  for g in 1..30 loop
    perform as_user('a8200000-0000-0000-0000-' || lpad(g::text, 12, '0'));
    begin perform setseed(0.059); exception when insufficient_privilege then null; end;
    perform claim_daily();
  end loop;
  perform as_user('');
end $$;
reset role;
select t_eq('spin: seeding random() before claiming doesn''t fix the amount paid',
  (select count(distinct amount_cents) > 1 from ledger_entries where type = 'daily_grant' and user_id::text like 'a8200000-%'), true);
rollback;
