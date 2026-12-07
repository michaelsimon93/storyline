-- STO-13: the settlement job. Every few minutes it reads Kalshi for markets that have open picks and passes the
-- result to settle_market. This migration adds what only that job reads: its schedule, its two settings, and the
-- table that remembers when a stuck market was last alerted (so a worker restart doesn't restart the alert clock).
-- Read by the job's own loaders, NOT the startup config, so a missing row skips only this job (STO-106, STO-112).

insert into app_config (key, value, value_type, is_public, description) values
  ('settlement_schedule_et', '"*/5 * * * *"', 'string', false,
   'When the settlement job runs (cron, ET). It looks only at markets with open picks whose game has tipped off, so a run with nothing to settle is one cheap query');
insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('settlement_alert_repeat_minutes', '60', 'int', 5, 1440, false,
   'A market stuck in settlement (unrecognised result, missing at Kalshi, or not finalized in time) alerts on the first run that sees it, then at most once per this many minutes until it is fixed. Its picks stay open meanwhile'),
  ('settlement_stuck_after_minutes', '480', 'int', 60, 4320, false,
   'A picked market Kalshi has not finalized this many minutes after tip-off is called stuck and alerted. 8 hours covers a long game plus Kalshi finalizing late; the picks stay open and the job keeps checking');

-- One row per market currently alerted as stuck; deleted when the market settles or stops being a problem.
-- Internal to the worker (ADR-016): no policies, no grants to users.
create table settlement_alerts (
  market_id        uuid primary key references markets(id) on delete cascade,
  problem          text not null check (problem in ('unrecognised_result', 'not_at_source', 'not_finalized')),
  first_alerted_at timestamptz not null default now(),
  last_alerted_at  timestamptz not null default now()
);
alter table settlement_alerts enable row level security;
revoke all on settlement_alerts from anon, authenticated;
