-- STO-22: the daily $10 claim.
-- Rules (Michael, Nov 14 + Dec 9):
--   * Once per storyline day (same 03:00 ET rollover as the stories, storyline_day()), any time that day.
--   * The offer expires at the next rollover; money already claimed is kept. Expiry is a time check, not a job.
--   * Not on the storyline day the user signed up: they already have the full starting balance.
-- The ledger's unique index ledger_one_daily (user_id, grant_date) is what makes a second claim impossible,
-- so two taps racing can't both pay. The function never checks-then-inserts; it inserts and lets the index decide.

-- The rollover hour now lives in one function, so storyline_day() and the day's end can't disagree.
-- STO-48 (configurable rollover) changes only storyline_rollover().
create function storyline_rollover() returns interval
language sql immutable as $$ select interval '3 hours' $$;

create or replace function storyline_day(ts timestamptz) returns date
language sql immutable as $$
  select ((ts at time zone 'America/New_York') - storyline_rollover())::date
$$;

-- When a storyline day ends (= the next one starts), as an instant. DST-safe: wall-clock arithmetic in New York.
create function storyline_day_ends_at(d date) returns timestamptz
language sql immutable as $$
  select ((d + 1)::timestamp + storyline_rollover()) at time zone 'America/New_York'
$$;

-- claim_status() asks "did this user see the modal since today's rollover?" on every page load.
create index events_user_event_idx on events (user_id, event, created_at);

-- What the UI needs, with no timezone math in the frontend. One row; nothing when the user has no profile.
--   claimable           the $10 can be collected right now
--   reason              'available' | 'claimed' | 'signup_day' (why it isn't, for copy and tests)
--   modal_shown_today   the once-a-day modal already opened today, on any device (from the events log)
create function claim_status()
returns table (claimable boolean, reason text, amount_cents integer, grant_date date,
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
    config_int('daily_grant_cents'),
    v_today,
    storyline_day_ends_at(v_today),
    v_claimed,
    v_shown;
end $$;

-- Collect today's grant. One transaction: the ledger row and the grant_claimed event commit together or not at all.
-- Errors: not_authenticated, no_profile, claim_signup_day, already_claimed.
-- Returns the amount credited and the new main-wallet balance, so the UI can update in place.
create function claim_daily(out amount_cents integer, out balance_cents integer)
language plpgsql security definer set search_path = public as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := storyline_today();
  v_wallet uuid;
  v_joined date;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select w.id, storyline_day(p.created_at) into v_wallet, v_joined
  from wallets w join profiles p on p.user_id = w.user_id
  where w.user_id = v_uid and w.kind = 'main';
  if not found then raise exception 'no_profile'; end if;  -- create_profile makes the profile and wallet together
  if v_joined >= v_today then raise exception 'claim_signup_day'; end if;

  amount_cents := config_int('daily_grant_cents');
  begin
    insert into ledger_entries (user_id, wallet_id, type, amount_cents, grant_date, memo)
    values (v_uid, v_wallet, 'daily_grant', amount_cents, v_today, 'Daily claim');
  exception when unique_violation then
    raise exception 'already_claimed';
  end;

  insert into events (user_id, event, props)
  values (v_uid, 'grant_claimed', jsonb_build_object('grant_date', v_today, 'amount_cents', amount_cents));

  select coalesce(sum(l.amount_cents), 0)::integer into balance_cents
  from ledger_entries l where l.wallet_id = v_wallet;
end $$;

-- The modal's two events. A convenience wrapper, not a guard: the client needn't send its own user id. (Users can
-- still insert their own events directly under STO-31's grant, so a faked showing only hides their own modal; money
-- never reads events.)
create function log_claim_modal(p_event text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from profiles where user_id = auth.uid()) then raise exception 'no_profile'; end if;
  if p_event not in ('claim_modal_shown', 'claim_modal_dismissed') then raise exception 'invalid_event'; end if;
  insert into events (user_id, event, props)
  values (auth.uid(), p_event, jsonb_build_object('grant_date', storyline_today()));
end $$;

-- New functions start locked (ADR-016); grant exactly these to signed-in users. The definer functions call
-- storyline_day_ends_at() as their owner, so it needs no grant. storyline_today() runs as the caller and calls
-- storyline_day(), which calls storyline_rollover(), so that one is granted like storyline_day() is.
revoke all on function storyline_rollover(), storyline_day_ends_at(date), claim_status(), claim_daily(), log_claim_modal(text)
  from public, anon, authenticated;
grant execute on function storyline_rollover()    to authenticated;
grant execute on function claim_status()          to authenticated;
grant execute on function claim_daily()           to authenticated;
grant execute on function log_claim_modal(text)   to authenticated;

update app_config set description = 'Daily claimable grant' where key = 'daily_grant_cents';
