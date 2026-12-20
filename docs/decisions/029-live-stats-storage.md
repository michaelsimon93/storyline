# ADR-029: Live stats are stored as one row per game and one row per carded player

**Status:** Accepted (Michael, Dec 18) · **Date:** 2026-12-18 · For STO-23 (spec §4 Live stats, design.md §3 Live stats side)

## Context
v1.1 shows live progress on cards during games: the score and period, the carded player's stat against the line, and four box-score stats picked per card stat. Only the worker calls ESPN (ADR-003), so it polls each in-progress game's summary about once a minute and must store what the app reads. The app already gets prices through Supabase Realtime. Later features (contests, a live leaderboard, the pre-game "last 5" side) may want player stats in SQL too.

## Options considered
- **Two tables (chosen):** `game_live` (one row per game: home and away score, period, status detail, ESPN's update time) and `player_live` (one row per carded player per game: minutes, points, rebounds, assists, threes made and attempted, field goals made and attempted, offensive rebounds, blocks, fouls, `played`, update time). The worker maps ESPN's box score into our columns, so ESPN's shape never leaves the worker (ADR-021). Realtime sends only the row that changed, and every column is plain SQL for later features. Cost: a migration when we want a stat we don't store yet.
- **One JSON box score per game:** `game_live` holds ESPN's whole box score. Faster to build and any stat is already there, but every poll resends the full blob to every open card, the app has to understand ESPN's field names (breaking ADR-021's provider-neutral core), and querying a player's stat means digging through JSON.

## Decision
1. `game_live` keyed by `game_id`, with `checked_at` (every poll) apart from `updated_at` (a value changed), so staleness reads true while `updated_at` says when a value last changed. (Every poll moves `checked_at`, so the `game_live` row is updated, and Realtime sends it, on every poll, quiet or not: about 4 a minute per live game at 15s, STO-264. `player_live` rows only change when a stat does.); `player_live` keyed by (`game_id`, `player_id`), only for players on today's cards. Both are written by the live-stats job through `withRun`, upserted, so a re-run writes the same rows (tier 1 idempotency test).
2. Rows are readable by signed-in users (they're public box scores) and writable only by the worker's role, with a "can't do it" test (ADR-016).
3. Values are whatever ESPN says now. A correction can lower a number; we don't keep history (spec §4).
4. The poll interval (`live_stats_interval_seconds`, 15s since STO-264; it was the cron row `live_stats_schedule_et`, once a minute), each summary's deadline (`live_stats_deadline_seconds`; summaries are fetched together, so it caps a run) and the stale threshold (`live_stats_stale_seconds`) are `app_config` rows; a `live_stats` flag turns the job and the stats side off together (ADR-018).
5. The opponent's team colors for the scoreboard need no feed change: `load-deck` already loads every team on the slate, and `deck.ts` already looks up the opponent.

## Consequences
- Adding a stat to the box strip later means a column plus a parser change, not just a UI change.
- Final numbers stay in `player_live` after the game, so Final cards and settled pick cells keep their frozen meter without another ESPN call.
- Live clock, period and score fields on an in-progress summary are not yet verified against a real live game; the parser PR records a fixture from one before it merges.
