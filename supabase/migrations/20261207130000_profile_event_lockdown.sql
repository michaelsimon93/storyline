-- STO-31: lock down events and profiles, enforce display-name rules in the database, and stop config bounds being
-- widened in the same update that sets a value. Rules and reasons are in each section.

-- =============================================================================
-- DISPLAY NAMES: 4-20 ASCII letters/digits/underscores, unique ignoring case, not reserved.
-- One trigger covers create_profile AND renames (a rename is a plain column update), and any direct insert.
-- Each failure has its own error code so the form can show a different message for each.
-- =============================================================================

-- "Similar" to a reserved name = equal after this: lower case, underscores removed, look-alikes folded
-- (0->o, 1->i, 3->e, 4->a, 5->s, and l->i so 1/l/i are one letter). Both sides go through it, so it only has to be consistent.
create function normalize_display_name(p text) returns text
language sql immutable parallel safe as $$
  select translate(replace(lower(p), '_', ''), '01345l', 'oieasi')
$$;
revoke all on function normalize_display_name(text) from public, anon, authenticated;   -- new functions start locked (ADR-016)

-- The reserved list is data, not code (ADR-018). A table, not an app_config row: config values are single typed scalars,
-- and a list would be a string we parse on every signup. A table gives one row per name and a unique index on the normalized
-- form, so two spellings of one name can't both be listed. Only the worker's role can read or change it.
create table reserved_display_names (
  name  text primary key check (normalize_display_name(name) <> '')
);
create unique index reserved_display_names_normalized_uniq on reserved_display_names (normalize_display_name(name));
alter table reserved_display_names enable row level security;   -- no policies: internal only
revoke all on reserved_display_names from anon, authenticated;
insert into reserved_display_names (name) values ('storyline'), ('admin'), ('support'), ('official'), ('simo');

create function check_display_name() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text := new.display_name;
begin
  -- Only names being set are checked, so a pre-rule name stays until its owner renames it.
  if tg_op = 'UPDATE' and n is not distinct from old.display_name then return new; end if;
  if coalesce(char_length(n), 0) < 4 then raise exception 'display_name_too_short'; end if;
  if char_length(n) > 20 then raise exception 'display_name_too_long'; end if;
  if n !~ '^[A-Za-z0-9_]+$' then raise exception 'display_name_invalid_chars'; end if;
  if exists (select 1 from reserved_display_names r where normalize_display_name(r.name) = normalize_display_name(n)) then
    raise exception 'display_name_reserved';
  end if;
  -- Serialize claims on the same name, so the loser of a race waits, then sees the winner's committed row and gets
  -- display_name_taken instead of a raw index error. (The unique index on lower(display_name) is still the guarantee.)
  perform pg_advisory_xact_lock(hashtext('display_name:' || lower(n)));
  if exists (select 1 from profiles p where lower(p.display_name) = lower(n) and p.user_id <> new.user_id) then
    raise exception 'display_name_taken';
  end if;
  return new;
end $$;
revoke all on function check_display_name() from public, anon, authenticated;
create trigger profiles_check_display_name before insert or update of display_name on profiles
  for each row execute function check_display_name();

-- Same function, same signature; it now tells "already has a profile" apart from "name taken".
create or replace function create_profile(p_display_name text, p_referrer uuid default null)
returns profiles
language plpgsql security definer set search_path = public as $$
declare
  v_profile profiles;
  v_wallet  uuid;
  v_constraint text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;

  insert into profiles (user_id, display_name, referrer_id)
  values (auth.uid(), trim(p_display_name), p_referrer)
  returning * into v_profile;

  insert into wallets (user_id, kind) values (auth.uid(), 'main') returning id into v_wallet;

  insert into ledger_entries (user_id, wallet_id, type, amount_cents, memo)
  values (auth.uid(), v_wallet, 'signup_grant', config_int('signup_grant_cents'), 'Welcome bankroll');

  return v_profile;
exception
  when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'profiles_display_name_uniq' then raise exception 'display_name_taken'; end if;
    if v_constraint = 'profiles_pkey' then raise exception 'profile_exists'; end if;
    raise;
end $$;

-- =============================================================================
-- REFERRALS: you can't be your own referrer, and nobody can read who referred whom.
-- =============================================================================
-- A self-referral is meaningless, so clear any that exist rather than let the constraint fail the migration.
update profiles set referrer_id = null where referrer_id = user_id;
alter table profiles add constraint profiles_not_own_referrer check (referrer_id is distinct from user_id);

-- Column-level select: names stay public (leaderboard, follows); referrer_id stays internal.
revoke select on profiles from anon, authenticated;
grant select (user_id, display_name, created_at) on profiles to authenticated;

-- =============================================================================
-- EVENTS: users choose neither the id nor the timestamp.
-- A chosen id could collide with another user's next insert; a chosen created_at could backdate analytics.
-- (The sequence grant stays: the id default draws from it as the inserting user.)
-- =============================================================================
revoke insert on events from anon, authenticated;
grant insert (user_id, event, card_id, props) on events to authenticated;

-- =============================================================================
-- CONFIG: bounds and type can't change in the same update that sets a value.
-- Otherwise "widen the max and set a value past the old one" passes validation in one step. Two steps are each
-- validated and audited on their own. (Body is 0001's, plus the first check.)
-- =============================================================================
create or replace function validate_app_config() returns trigger
language plpgsql as $$
declare
  t text := jsonb_typeof(new.value);
  ok boolean;
begin
  if tg_op = 'UPDATE' and new.value is distinct from old.value
     and (new.value_type, new.min_value, new.max_value) is distinct from (old.value_type, old.min_value, old.max_value) then
    raise exception 'invalid config %: change value_type, min_value or max_value in a separate update from the value', new.key;
  end if;
  ok := case new.value_type
    when 'int'    then t = 'number' and (new.value)::numeric = trunc((new.value)::numeric)
    when 'number' then t = 'number'
    when 'bool'   then t = 'boolean'
    when 'string' then t = 'string'
  end;
  if ok and new.value_type in ('int', 'number') then
    -- Numeric settings always keep explicit bounds (no "remove the max, then set anything").
    ok := new.min_value is not null and new.max_value is not null
      and (new.value)::numeric between new.min_value and new.max_value;
  end if;
  if ok and new.value_type = 'int' then
    ok := (new.value)::numeric between -2147483648 and 2147483647;  -- must fit config_int()
  end if;
  if not ok then
    raise exception 'invalid config %: % (expected % in [%, %])',
      new.key, new.value, new.value_type, coalesce(new.min_value::text, '-inf'), coalesce(new.max_value::text, 'inf');
  end if;
  new.updated_at := now();
  return new;
end $$;
