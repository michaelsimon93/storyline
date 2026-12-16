-- STO-236: the Leaders tab's v1 board, ranked by Return.
-- Rules (Michael, Dec 15-16):
--   * Return = settled net, the same number as the Picks tab: cash back minus cash staked, over settled picks
--     (won, lost, void). A void nets to zero. A free-credit pick staked no cash, so its win counts its payout only.
--     (Same rule as netOf() in web/lib/my-picks.ts.)
--   * You're on the board once you have at least one won or lost pick. Open picks and voids alone don't count.
-- Defaults taken in STO-236, flagged to Michael: all-time (no reset); ties share a rank (1, 2, 2, 4) and sort by name.
--
-- Why a definer function and not a grant on picks: picks stay private (spec §8). The function reads every user's
-- picks as its owner and hands back only rank, display name and Return. No user id, balance, pick or record leaves it.
-- Why computed on read: a few hundred settled picks a day sum in well under a millisecond. When that stops being true,
-- a totals table kept by settle_market can replace the body without changing what the app calls.

insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('leaderboard_size', '100', 'int', 10, 500, false,
   'How many ranked rows the Leaders tab shows (ties at the cutoff are all kept). The caller''s own row is always included');

-- One row per listed user, best Return first. Only the caller's row carries behind_rank / behind_cents: the nearest
-- better rank and how far behind it they are, for the pinned row's "$1.36 behind #13". Nothing for #1.
create function leaderboard_return()
returns table (rank integer, display_name text, return_cents integer, is_me boolean,
               behind_rank integer, behind_cents integer)
language sql stable security definer set search_path = public as $$
  with totals as (
    select p.user_id,
           sum(coalesce(p.payout_cents, 0) - case when p.credit_id is null then p.stake_cents else 0 end)::integer
             as return_cents
    from picks p
    where p.status <> 'open'
    group by p.user_id
    having count(*) filter (where p.status in ('won', 'lost')) > 0
  ),
  ranked as (
    select t.user_id, pr.display_name, t.return_cents,
           rank() over (order by t.return_cents desc)::integer as rank
    from totals t
    join profiles pr on pr.user_id = t.user_id
  ),
  me as (select r.rank, r.return_cents from ranked r where r.user_id = auth.uid()),
  ahead as (
    -- The lowest Return still above mine is the rank right ahead of me.
    select r.rank, r.return_cents from ranked r, me
    where r.return_cents > me.return_cents
    order by r.return_cents asc limit 1
  )
  -- coalesce: with no auth.uid() every row is plainly not the caller's (false, not null).
  select r.rank, r.display_name, r.return_cents, coalesce(r.user_id = auth.uid(), false),
         case when r.user_id = auth.uid() then (select a.rank from ahead a) end,
         case when r.user_id = auth.uid() then (select a.return_cents - r.return_cents from ahead a) end
  from ranked r
  where r.rank <= config_int('leaderboard_size') or r.user_id = auth.uid()
  order by r.rank, lower(r.display_name)
$$;

-- Locked by default (ADR-016); signed-in users only. The function runs config_int() as its owner.
revoke all on function leaderboard_return() from public, anon, authenticated;
grant execute on function leaderboard_return() to authenticated;
