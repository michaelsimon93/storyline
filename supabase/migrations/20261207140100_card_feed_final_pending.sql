-- STO-41: card_feed tells "game final, result pending" apart from "locked" and "settled", and the
-- app can read the stale-price limit.
--
-- final_pending = ESPN says the game is final (games.status) and the market has no result yet.
-- The market's own `closed` status isn't the same thing: Kalshi can stop trading before the game ends.
-- Canceled games stay `locked`: there is no result coming to wait for.
-- place_pick only accepts `open`, so a final_pending card can't take a pick.
create or replace view card_feed
with (security_invoker = true) as
select
  c.*,
  coalesce(c.locks_at, g.tip_off_at) as lock_at,
  g.tip_off_at,
  g.status as game_status,
  m.kind as market_kind, m.title as market_title, m.stat, m.strike,
  m.yes_ask_cents, m.no_ask_cents, m.prices_updated_at, m.result,
  case
    when m.result is not null                                      then 'settled'::card_state
    -- Pre-game cards follow the game: ESPN's status beats the scheduled tip-off time.
    when c.locks_at is null and g.status = 'in_progress'           then 'live'::card_state
    when g.status = 'final'                                        then 'final_pending'::card_state  -- every card, in-game too
    when g.status = 'canceled'                                     then 'locked'::card_state
    when now() >= coalesce(c.locks_at, g.tip_off_at)
         and g.status = 'in_progress'                              then 'live'::card_state   -- v1 UI: "Locked"
    when now() >= coalesce(c.locks_at, g.tip_off_at)               then 'locked'::card_state
    when c.is_out or m.status <> 'open'                            then 'out'::card_state
    else 'open'::card_state
  end as state,
  -- Our own market status (open | paused | closed | settled), so the UI can tell paused from closed
  -- from settled; `state` folds all three into `out`. Last, because create or replace can only append.
  m.status as market_status
from cards c
join games   g on g.id = c.game_id
join markets m on m.id = c.market_id;

-- create or replace keeps the grants, but state them so this file stands on its own.
revoke all on card_feed from anon, authenticated;
grant select on card_feed to authenticated;

-- The UI reads the threshold instead of hard-coding 2 minutes. Same key place_pick enforces.
update app_config set is_public = true where key = 'max_price_age_seconds';
