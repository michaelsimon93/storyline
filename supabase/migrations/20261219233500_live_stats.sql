-- STO-254 (STO-23, ADR-029): live stats for cards during games. The worker polls ESPN's game summary for each carded
-- game that is in progress and writes the score here and the carded players' box stats in player_live. Both are public
-- box scores, so any signed-in user can read them; only the worker writes (ADR-016). Realtime pushes changed rows.

create table game_live (
  game_id       uuid primary key references games(id) on delete cascade,
  home_score    smallint not null check (home_score >= 0),
  away_score    smallint not null check (away_score >= 0),
  period        smallint check (period > 0),            -- ESPN's period number (5 = OT); null once final
  period_label  text not null,                          -- what the scoreboard shows: Q3, HALF, END Q3, OT, 2OT, FINAL
  phase         text not null check (phase in ('live', 'break', 'final')),
  checked_at    timestamptz not null default now(),     -- the last poll that read this game, changed or not: staleness reads this
  updated_at    timestamptz not null default now()      -- the last time a value here changed
);

create table player_live (
  game_id             uuid not null references games(id) on delete cascade,
  player_id           uuid not null references players(id) on delete cascade,
  -- False while ESPN lists him with no stats: he hasn't checked in yet (mid-game) or didn't play (final). Never "scratched":
  -- ESPN marks a player who hasn't entered as did-not-play too, so the card asks his Out status for that (spec §4).
  played              boolean not null,
  minutes             smallint not null default 0 check (minutes >= 0),
  points              smallint not null default 0 check (points >= 0),
  rebounds            smallint not null default 0 check (rebounds >= 0),
  assists             smallint not null default 0 check (assists >= 0),
  offensive_rebounds  smallint not null default 0 check (offensive_rebounds >= 0),
  blocks              smallint not null default 0 check (blocks >= 0),
  fouls               smallint not null default 0 check (fouls >= 0),
  fg_made             smallint not null default 0 check (fg_made >= 0),
  fg_attempted        smallint not null default 0 check (fg_attempted >= fg_made),
  threes_made         smallint not null default 0 check (threes_made >= 0),
  threes_attempted    smallint not null default 0 check (threes_attempted >= threes_made),
  updated_at          timestamptz not null default now(),
  primary key (game_id, player_id)
);

alter table game_live   enable row level security;
alter table player_live enable row level security;
revoke all on game_live, player_live from anon, authenticated;
grant select on game_live, player_live to authenticated;
create policy read_game_live   on game_live   for select to authenticated using (true);
create policy read_player_live on player_live for select to authenticated using (true);
alter publication supabase_realtime add table game_live, player_live;

-- Settings (ADR-018). The schedule is read by the job's own tolerant loader (STO-106).
insert into app_config (key, value, value_type, min_value, max_value, is_public, description) values
  ('live_stats_schedule_et', '"* * * * *"', 'string', null, null, false,
   'When the live-stats poll runs (cron, ET). It asks ESPN only while a carded game is in progress, or just went final, so idle runs are one cheap query and write no pipeline_runs row'),
  ('live_stats_deadline_seconds', '40', 'int', 10, 55, false,
   'How long the live-stats poll waits for one game''s ESPN summary, retries included. Summaries are fetched together, so this caps a run, keeping it under the next minute''s poll'),
  ('live_stats_stale_seconds', '180', 'int', 60, 3600, true,
   'A Live card shows "Updated 9:42 PM" once its game''s stats were last checked longer ago than this (spec §4)');

-- Off until the story card ships: off, the worker makes no summary calls and the app shows Live cards as before.
insert into feature_flags (key, description, enabled, is_public) values
  ('live_stats', 'Live stats on cards during games (STO-23). Off: no ESPN summary polling, and Live cards look as they did before v1.1', false, true);
