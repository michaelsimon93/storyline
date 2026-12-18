-- STO-247: the daily claim becomes a spin. The server picks a weighted amount inside claim_daily(); the wheel in the app
-- only animates to the amount it's told (ADR-028).
-- Rules kept from STO-22: once per storyline day, never on the sign-up day, a second claim is impossible
-- (ledger_one_daily decides, not a check-then-insert).

-- ---------------------------------------------------------------- the odds
-- One row per (tier, amount). Weights are relative integers, not percentages, so a tier can be retuned by editing one
-- row without making the rest add up to 100. Only 'base' exists now. Streak tiers (later, ADR-015) add rows under a new
-- tier name and change claim_spin_tier(); nothing else moves.
create table claim_spin_odds (
  tier          text    not null check (tier ~ '^[a-z0-9_]+$'),
  amount_cents  integer not null check (amount_cents > 0 and amount_cents <= 100000),
  weight        integer not null check (weight > 0),
  primary key (tier, amount_cents)
);
alter table claim_spin_odds enable row level security;   -- no policies: only the definer functions read it
revoke all on claim_spin_odds from public, anon, authenticated;

-- Decided by Michael, Dec 16: about $10.30 a day on average, kept small until streaks let status earn more.
insert into claim_spin_odds (tier, amount_cents, weight) values
  ('base',   500, 60),
  ('base',  1000, 22),
  ('base',  1500,  9),
  ('base',  2500,  5),
  ('base',  5000,  3),
  ('base', 10000,  1);

-- Odds changes are money changes, so they're audited alongside app_config and feature_flags.
alter table config_audit drop constraint config_audit_target_check;
alter table config_audit add constraint config_audit_target_check check (target in ('config', 'flag', 'spin_odds'));
create function audit_spin_odds_change() returns trigger
language plpgsql as $$
begin
  insert into config_audit (target, key, old_value, new_value)
  values ('spin_odds',
          coalesce(new.tier, old.tier) || ':' || coalesce(new.amount_cents, old.amount_cents),
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;
create trigger claim_spin_odds_audit after insert or update or delete on claim_spin_odds
  for each row execute function audit_spin_odds_change();

-- Which odds a user spins with. Everyone is 'base' for now; this is the one seam streak tiers will change.
create function claim_spin_tier(p_user uuid) returns text
language sql stable as $$ select 'base'::text $$;

-- The weighted pick, as a pure function of a roll in [0, 1), so tests can hit exact boundaries. claim_daily passes
-- claim_spin_roll(). Amounts are walked smallest first: with base weights, rolls [0, .60) pay $5, [.60, .82) $10, and so on.
create function claim_spin_pick(p_tier text, p_roll double precision) returns integer
language plpgsql stable set search_path = public as $$
declare
  v_total  bigint;
  v_target bigint;
  v_amount integer;
begin
  if p_roll is null or p_roll < 0 or p_roll >= 1 then raise exception 'invalid_roll'; end if;
  select sum(weight) into v_total from claim_spin_odds where tier = p_tier;
  if v_total is null then raise exception 'no_spin_odds'; end if;
  v_target := floor(p_roll * v_total)::bigint;   -- 0 .. total-1
  select amount_cents into v_amount from (
    select amount_cents, sum(weight) over (order by amount_cents) as upto
    from claim_spin_odds where tier = p_tier
  ) w where w.upto > v_target order by w.upto limit 1;
  return v_amount;
end $$;

-- The roll: 52 random bits from gen_random_uuid() (the OS's secure generator), as a number in [0, 1). Not random():
-- any session can call setseed() and choose random()'s next value, which would choose the payout (qa, PR 148).
-- Hex digits 1-12 and 14: digit 13 is the UUID's fixed version nibble (reviewer, PR 148).
create function claim_spin_roll() returns double precision
language sql volatile as $$
  select ('x' || substr(h, 1, 12) || substr(h, 14, 1))::bit(52)::bigint / 4503599627370496.0
  from (select replace(gen_random_uuid()::text, '-', '') as h) u
$$;

-- ---------------------------------------------------------------- claim_status: the wheel's amounts replace the flat amount
-- The app draws its slices from wheel_cents (smallest first), so changing the odds table never needs an app release.
drop function claim_status();
create function claim_status()
returns table (claimable boolean, reason text, wheel_cents integer[], grant_date date,
               expires_at timestamptz, claimed_today boolean, modal_shown_today boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid     uuid := auth.uid();
  v_today   date := storyline_today();
  v_joined  date;
  v_claimed boolean;
  v_shown   boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  select storyline_day(created_at) into v_joined from profiles where user_id = v_uid;
  if not found then return; end if;

  v_claimed := exists (select 1 from ledger_entries l
                       where l.user_id = v_uid and l.type = 'daily_grant' and l.grant_date = v_today);
  v_shown := exists (select 1 from events e
                     where e.user_id = v_uid and e.event = 'claim_modal_shown'
                       and e.created_at >= storyline_day_ends_at(v_today - 1));

  return query select
    not v_claimed and v_joined < v_today,
    case when v_claimed then 'claimed' when v_joined >= v_today then 'signup_day' else 'available' end,
    coalesce((select array_agg(o.amount_cents order by o.amount_cents) from claim_spin_odds o
               where o.tier = claim_spin_tier(v_uid)), '{}'),
    v_today,
    storyline_day_ends_at(v_today),
    v_claimed,
    v_shown;
end $$;

-- ---------------------------------------------------------------- claim_daily: spin, then pay, in one transaction
-- Same checks and errors as STO-22. The amount is picked before the insert; if the unique index refuses the row
-- (already claimed), the transaction rolls back and the roll is simply thrown away, so re-trying can't re-roll a win.
create or replace function claim_daily(out amount_cents integer, out balance_cents integer)
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := storyline_today();
  v_wallet uuid;
  v_joined date;
  v_tier   text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select w.id, storyline_day(p.created_at) into v_wallet, v_joined
  from wallets w join profiles p on p.user_id = w.user_id
  where w.user_id = v_uid and w.kind = 'main';
  if not found then raise exception 'no_profile'; end if;
  if v_joined >= v_today then raise exception 'claim_signup_day'; end if;

  v_tier := claim_spin_tier(v_uid);
  amount_cents := claim_spin_pick(v_tier, claim_spin_roll());
  begin
    insert into ledger_entries (user_id, wallet_id, type, amount_cents, grant_date, memo)
    values (v_uid, v_wallet, 'daily_grant', amount_cents, v_today, 'Daily spin');
  exception when unique_violation then
    raise exception 'already_claimed';
  end;

  insert into events (user_id, event, props)
  values (v_uid, 'grant_claimed',
          jsonb_build_object('grant_date', v_today, 'amount_cents', amount_cents, 'tier', v_tier));

  select coalesce(sum(l.amount_cents), 0)::integer into balance_cents
  from ledger_entries l where l.wallet_id = v_wallet;
end $$;

-- Locked down (ADR-016). Users reach the odds only through claim_status/claim_daily, which run as their owner.
revoke all on function claim_spin_tier(uuid), claim_spin_pick(text, double precision), claim_spin_roll(), audit_spin_odds_change(),
  claim_status() from public, anon, authenticated;
grant execute on function claim_status() to authenticated;

update app_config set description = 'Unused since STO-247 (the daily spin picks the amount from claim_spin_odds)'
  where key = 'daily_grant_cents';
