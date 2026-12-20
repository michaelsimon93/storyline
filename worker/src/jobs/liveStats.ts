// The live-stats poll (STO-254, STO-23; spec §4 "Live stats", ADR-029). While a carded game is on, it reads ESPN's game
// summary every 15 seconds (STO-264, for the clock) and writes the score and clock to game_live and each carded player's box stats to player_live.
//
// - Which games: today's slate (storyline_today()) and yesterday's, with at least one card, that are in progress, plus
//   games that went final but whose final box score isn't written yet. Yesterday's is there so a game still running at
//   the 03:00 rollover gets its final box score (reviewer, PR 152); it stops once that's written. Once game_live reads final the
//   game is never polled again, so the final numbers stay as Final cards and settled pick cells show them.
// - Which players: only those on a card for that game. A carded player ESPN doesn't list is left alone.
// - Safe to re-run: every write is an upsert keyed by game (and player). A player_live row only changes when a value
//   did. game_live.checked_at moves on every poll (so its row, and a Realtime event, goes out every poll), letting the
//   app tell "nothing happened" from "we stopped hearing" (live_stats_stale_seconds); updated_at moves only on a change.
// - Values are what ESPN says now: a correction can lower a number, and we write it (spec §4).
// - Quiet when idle: the flag and "any game to poll?" are checked before withRun, so a run with nothing to do makes no
//   ESPN call and writes no pipeline_runs row (it runs every 15 seconds, all day).
// - Summaries are fetched together, each with live_stats_deadline_seconds, so one slow game can't push the next
//   run back (the scheduler skips a run while the last one is still going; qa, PR 152).
// - One game's failure (its fetch, its answer, or its write) doesn't stop the others; it is listed in `failed`. If every
//   game failed the run throws, so it is recorded failed and alerted like any job.
// - Written only when it checks out: ESPN's home and away team ids must match ours (no ids on our side = not checked =
//   not written). A summary that hasn't caught up with tip-off ("pre") writes nothing, and a final with no box score
//   yet writes nothing, so the game isn't frozen before its final lines arrive. Both are retried next run.

import type { Db } from "../lib/db.js";
import { withRun } from "../lib/db.js";
import { flagOn } from "../lib/config.js";
import * as espn from "../sources/espn.js";
import type { LiveSummary } from "../domain/espnLive.js";
import { LEAGUE, resolveSlateDate } from "./ingest.js";

export const JOB = "live_stats";
export const FLAG = "live_stats";

export type GetSummary = (eventId: string, deadlineMs: number) => Promise<LiveSummary>;

export type LiveStatsResult =
  | { status: "off" }
  | { status: "idle" }
  | { status: "ok"; slate_date: string; games: string[]; players: number; waiting: string[]; failed: string[] };

interface Target { id: string; espn: string; label: string; homeEspn: string | null; awayEspn: string | null }

async function targets(db: Db, slateDate: string): Promise<Target[]> {
  const { rows } = await db.query<Target>(
    `select g.id, ge.external_id as espn, a.abbr || ' @ ' || h.abbr as label,
            he.external_id as "homeEspn", ae.external_id as "awayEspn"
       from games g
       join teams h on h.id = g.home_team_id
       join teams a on a.id = g.away_team_id
       join external_ids ge on ge.game_id = g.id and ge.source = $3 and ge.kind = 'game'
       left join external_ids he on he.team_id = g.home_team_id and he.source = $3 and he.kind = 'team'
       left join external_ids ae on ae.team_id = g.away_team_id and ae.source = $3 and ae.kind = 'team'
      where g.slate_date in ($1::date, $1::date - 1) and g.league = $2::league
        and g.status in ('in_progress', 'final')
        and exists (select 1 from cards c where c.game_id = g.id)
        and not exists (select 1 from game_live gl where gl.game_id = g.id and gl.phase = 'final')
      order by g.tip_off_at, label`,
    [slateDate, LEAGUE, espn.SOURCE]);
  return rows;
}

export async function runLiveStats(db: Db, opts: { date?: string; getSummary?: GetSummary } = {}): Promise<LiveStatsResult> {
  if (!(await flagOn(db, FLAG))) return { status: "off" };
  const slateDate = await resolveSlateDate(db, opts.date);
  const games = await targets(db, slateDate);
  if (!games.length) return { status: "idle" };
  const getSummary = opts.getSummary ?? ((id: string, deadlineMs: number) => espn.getLiveSummary(id, { deadlineMs }));

  return withRun(db, JOB, slateDate, async () => {
    const { rows: carded } = await db.query<{ game_id: string; player_id: string; espn: string }>(
      `select distinct c.game_id, c.player_id, x.external_id as espn
         from cards c
         join external_ids x on x.player_id = c.player_id and x.source = $2 and x.kind = 'player'
        where c.game_id = any($1::uuid[]) and c.player_id is not null`,
      [games.map((g) => g.id), espn.SOURCE]);

    const { rows: [cfg] } = await db.query<{ s: number }>(`select config_int('live_stats_deadline_seconds') as s`);
    const deadlineMs = cfg!.s * 1_000;
    const answers = await Promise.allSettled(games.map((g) => getSummary(g.espn, deadlineMs)));

    const result = { status: "ok" as const, slate_date: slateDate, games: [] as string[], players: 0, waiting: [] as string[], failed: [] as string[] };
    for (const [i, g] of games.entries()) {
      const a = answers[i]!;
      if (a.status === "rejected") { result.failed.push(`${g.label}: ${a.reason instanceof Error ? a.reason.message : a.reason}`); continue; }
      const s = a.value;
      if (!g.homeEspn || !g.awayEspn || s.home.espnTeamId !== g.homeEspn || s.away.espnTeamId !== g.awayEspn) {
        result.failed.push(`${g.label}: ESPN event ${g.espn} is ${s.away.espnTeamId} @ ${s.home.espnTeamId}` +
          (!g.homeEspn || !g.awayEspn ? " and our teams have no ESPN ids to check it against" : ""));
        continue;
      }
      if (s.phase === "pre") { result.waiting.push(`${g.label}: ESPN's summary hasn't tipped off yet`); continue; }
      if (s.phase === "final" && s.players.size === 0) { result.waiting.push(`${g.label}: final, box score not posted yet`); continue; }
      try {
        result.players += await write(db, g.id, s, carded.filter((c) => c.game_id === g.id));
        result.games.push(`${g.label}: ${s.away.score}-${s.home.score} ${s.periodLabel}${s.clock ? ` ${s.clock}` : ""}`);
      } catch (err) {
        result.failed.push(`${g.label}: ${err instanceof Error ? err.message : err}`);
      }
    }
    if (result.failed.length === games.length) throw new Error(`live_stats: every summary failed: ${result.failed.join("; ")}`);
    return result;
  });
}

/** Upserts one game's score and its carded players' lines. Returns the number of player rows sent. */
async function write(db: Db, gameId: string, s: LiveSummary, carded: { player_id: string; espn: string }[]): Promise<number> {
  await db.query(
    `insert into game_live (game_id, home_score, away_score, period, period_label, phase, clock)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (game_id) do update set
       home_score = excluded.home_score, away_score = excluded.away_score, period = excluded.period,
       period_label = excluded.period_label, phase = excluded.phase, clock = excluded.clock, checked_at = now(),
       updated_at = case when (game_live.home_score, game_live.away_score, game_live.period, game_live.period_label, game_live.phase, game_live.clock)
                              is distinct from (excluded.home_score, excluded.away_score, excluded.period, excluded.period_label, excluded.phase, excluded.clock)
                         then now() else game_live.updated_at end`,
    [gameId, s.home.score, s.away.score, s.period, s.periodLabel, s.phase, s.clock]);

  const rows = carded.filter((c) => s.players.has(c.espn)).map((c) => {
    const p = s.players.get(c.espn) ?? null;
    return { player_id: c.player_id, played: p !== null, minutes: p?.minutes ?? 0, points: p?.points ?? 0,
      rebounds: p?.rebounds ?? 0, assists: p?.assists ?? 0, offensive_rebounds: p?.offensiveRebounds ?? 0,
      blocks: p?.blocks ?? 0, fouls: p?.fouls ?? 0, fg_made: p?.fgMade ?? 0, fg_attempted: p?.fgAttempted ?? 0,
      threes_made: p?.threesMade ?? 0, threes_attempted: p?.threesAttempted ?? 0 };
  });
  if (!rows.length) return 0;
  await db.query(
    `insert into player_live (game_id, player_id, played, minutes, points, rebounds, assists, offensive_rebounds,
                              blocks, fouls, fg_made, fg_attempted, threes_made, threes_attempted)
     select $1, r.player_id, r.played, r.minutes, r.points, r.rebounds, r.assists, r.offensive_rebounds,
            r.blocks, r.fouls, r.fg_made, r.fg_attempted, r.threes_made, r.threes_attempted
       from jsonb_to_recordset($2) as r(player_id uuid, played boolean, minutes int, points int, rebounds int, assists int,
            offensive_rebounds int, blocks int, fouls int, fg_made int, fg_attempted int, threes_made int, threes_attempted int)
     on conflict (game_id, player_id) do update set
       played = excluded.played, minutes = excluded.minutes, points = excluded.points, rebounds = excluded.rebounds,
       assists = excluded.assists, offensive_rebounds = excluded.offensive_rebounds, blocks = excluded.blocks,
       fouls = excluded.fouls, fg_made = excluded.fg_made, fg_attempted = excluded.fg_attempted,
       threes_made = excluded.threes_made, threes_attempted = excluded.threes_attempted, updated_at = now()
     where (player_live.played, player_live.minutes, player_live.points, player_live.rebounds, player_live.assists,
            player_live.offensive_rebounds, player_live.blocks, player_live.fouls, player_live.fg_made,
            player_live.fg_attempted, player_live.threes_made, player_live.threes_attempted)
           is distinct from
           (excluded.played, excluded.minutes, excluded.points, excluded.rebounds, excluded.assists,
            excluded.offensive_rebounds, excluded.blocks, excluded.fouls, excluded.fg_made,
            excluded.fg_attempted, excluded.threes_made, excluded.threes_attempted)`,
    [gameId, JSON.stringify(rows)]);
  return rows.length;
}
