// The live-stats poll end to end (STO-254): real Postgres, the real ESPN client over a mocked fetch serving the recorded
// OKC @ CHA summary (Dec 18 2026), live in Q3 and then final. Proves: carded players only, safe to re-run (same rows,
// nothing rewritten), corrections write, the final box score is written once and the game is then left alone, a
// mismatched event writes nothing, and the flag and idle checks make no ESPN call and write no run row.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { runLiveStats } from "../src/jobs/liveStats.js";
import { parseLiveSummary } from "../src/domain/espnLive.js";
import { optionalScheduledJobs } from "../src/jobs/index.js";
import type { Db } from "../src/lib/db.js";
import { freshDb } from "./helpers/testDb.js";
import { fixture, installFetch, json } from "./helpers/mockFetch.js";

const skip = !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL to run integration tests";
const GAME = "a9000000-0000-0000-0000-0000000000e1";       // OKC @ CHA, carded
const UNCARDED = "a9000000-0000-0000-0000-0000000000e2";   // in progress, no card: never polled
const SGA = "a9000000-0000-0000-0000-0000000000b1", BARN = "a9000000-0000-0000-0000-0000000000b2", MCCAIN = "a9000000-0000-0000-0000-0000000000b3";

let db: Db | null = null;

/** ESPN answering every summary with this body (a fixture name or an object). */
function useEspn(body: string | object) {
  return installFetch((url) => url.pathname.endsWith("/summary")
    ? json(typeof body === "string" ? fixture(body) : body) : undefined);
}
const live = () => structuredClone(fixture("espn-summary-401910133-live.json")) as any;
const gameRow = async () => (await db!.query(`select home_score, away_score, period, period_label, phase, clock, checked_at, updated_at from game_live where game_id = $1`, [GAME])).rows[0];
const playerRows = async () => (await db!.query(`select player_id, played, minutes, points, fg_made, fg_attempted, threes_made, updated_at from player_live order by player_id`)).rows;
const runs = async () => Number((await db!.query(`select count(*) n from pipeline_runs where job = 'live_stats'`)).rows[0].n);
const flag = (on: boolean) => db!.query(`update feature_flags set enabled = $1 where key = 'live_stats'`, [on]);

before(async () => {
  db = await freshDb("storyline_live_stats_test");
  if (!db) return;
  await db.query(`
    insert into teams (id, league, name, abbr) values (1,'nba','Hornets','CHA'), (2,'nba','Thunder','OKC'), (3,'nba','C','XXC'), (4,'nba','D','XXD');
    insert into external_ids (source, kind, league, external_id, team_id) values ('espn','team','nba','30',1), ('espn','team','nba','25',2);
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at, status) values
      ('${GAME}','nba',storyline_today(),1,2, now() - interval '90 minutes','in_progress'),
      ('${UNCARDED}','nba',storyline_today(),3,4, now() - interval '90 minutes','in_progress');
    insert into external_ids (source, kind, league, external_id, game_id) values ('espn','game','nba','401910133','${GAME}'), ('espn','game','nba','999','${UNCARDED}');
    insert into players (id, league, full_name, team_id) values
      ('${SGA}','nba','Shai Gilgeous-Alexander',2), ('${BARN}','nba','Brooks Barnhizer',2), ('${MCCAIN}','nba','Jared McCain',2);
    insert into external_ids (source, kind, league, external_id, player_id) values
      ('espn','player','nba','4278073','${SGA}'), ('espn','player','nba','4684208','${BARN}'), ('espn','player','nba','4683778','${MCCAIN}');`);
  // SGA and Barnhizer are on cards; McCain plays but has no card.
  for (const [i, player, strike] of [[1, SGA, 30], [2, BARN, 2]] as const) {
    await db.query(`
      insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
        values ('a9000000-0000-0000-0000-0000000000d${i}','nba','${GAME}','player_stat','x','${player}','points',${strike},40,61,'open',now());
      insert into cards (id, slate_date, sort_key, game_id, subject, player_id, team_id, market_id, blurb)
        values ('a9000000-0000-0000-0000-0000000000c${i}', storyline_today(), ${i}, '${GAME}', 'player', '${player}', 2, 'a9000000-0000-0000-0000-0000000000d${i}', 'b');`);
  }
});
after(async () => { await db?.end(); });

test("with the flag off (as shipped), a run asks ESPN nothing and writes nothing", { skip }, async () => {
  const f = useEspn("espn-summary-401910133-live.json");
  try {
    assert.deepEqual(await runLiveStats(db!), { status: "off" });
    assert.deepEqual(f.calls, []);
    assert.equal(await runs(), 0);
  } finally { f.restore(); }
});

test("live: the score and Q3 go to game_live; only carded players go to player_live; one call for the carded game", { skip }, async () => {
  await flag(true);
  const f = useEspn("espn-summary-401910133-live.json");
  try {
    const r = await runLiveStats(db!);
    assert.equal(r.status, "ok");
    assert.deepEqual(r.status === "ok" && r.games, ["OKC @ CHA: 69-76 Q3 6:20"]);
    assert.equal(f.calls.length, 1, "the uncarded game is never polled");
    const g = await gameRow();
    assert.deepEqual([g.home_score, g.away_score, g.period, g.period_label, g.phase, g.clock], [76, 69, 3, "Q3", "live", "6:20"]);
    const p = await playerRows();
    assert.deepEqual(p.map((x: any) => [x.player_id, x.played, x.minutes, x.points, x.fg_made, x.fg_attempted, x.threes_made]), [
      [SGA, true, 22, 9, 3, 15, 1],
      [BARN, false, 0, 0, 0, 0, 0],   // hasn't checked in: listed, no stats
    ], "McCain has no card, so no row");
  } finally { f.restore(); }
});

test("a re-run with the same answer is safe: same rows, nothing rewritten, only checked_at moves", { skip }, async () => {
  const before = { g: await gameRow(), p: await playerRows() };
  const f = useEspn("espn-summary-401910133-live.json");
  try {
    await runLiveStats(db!);
    const g = await gameRow();
    assert.deepEqual(await playerRows(), before.p, "player rows (updated_at included) are untouched");
    assert.equal(g.updated_at.getTime(), before.g.updated_at.getTime(), "no value changed, so updated_at holds");
    assert.ok(g.checked_at > before.g.checked_at, "checked_at records the poll");
  } finally { f.restore(); }
});

test("a clock that ticked with nothing else changed is a change: written, and updated_at moves so Realtime sends it", { skip }, async () => {
  const before = await gameRow();
  const d = live();
  d.header.competitions[0].status.displayClock = "5:58";
  const f = useEspn(d);
  try {
    await runLiveStats(db!);
    const g = await gameRow();
    assert.equal(g.clock, "5:58");
    assert.ok(g.updated_at > before.updated_at);
  } finally { f.restore(); }
});

test("an ESPN correction that lowers a number is written as ESPN says it", { skip }, async () => {
  const d = live();
  const sga = d.boxscore.players[0].statistics[0].athletes.find((a: any) => a.athlete.id === "4278073");
  sga.stats[1] = "7";
  const f = useEspn(d);
  try {
    await runLiveStats(db!);
    assert.equal((await playerRows()).find((x: any) => x.player_id === SGA).points, 7);
  } finally { f.restore(); }
});

test("an event whose teams aren't ours writes nothing; if every game fails the run is recorded failed", { skip }, async () => {
  const d = live();
  d.header.competitions[0].competitors[0].team.id = "2";
  const before = { g: await gameRow(), p: await playerRows() };
  const f = useEspn(d);
  try {
    await assert.rejects(runLiveStats(db!), /every summary failed: OKC @ CHA: ESPN event 401910133 is 25 @ 2/);
    assert.deepEqual(await playerRows(), before.p);
    assert.equal((await gameRow()).home_score, before.g.home_score);
    const last = (await db!.query(`select status from pipeline_runs where job = 'live_stats' order by id desc limit 1`)).rows[0];
    assert.equal(last.status, "failed");
  } finally { f.restore(); }
});

test("final: the final box score is written once, then the game is never polled again", { skip }, async () => {
  await db!.query(`update games set status = 'final' where id = $1`, [GAME]);
  const f = useEspn("espn-summary-401910133-final.json");
  try {
    await runLiveStats(db!);
    const g = await gameRow();
    assert.deepEqual([g.home_score, g.away_score, g.period, g.period_label, g.phase, g.clock], [121, 109, null, "FINAL", "final", null]);
    const p = await playerRows();
    assert.deepEqual(p.map((x: any) => [x.player_id, x.played, x.minutes, x.points]), [[SGA, true, 35, 20], [BARN, true, 1, 0]]);
    const runsBefore = await runs();
    assert.deepEqual(await runLiveStats(db!), { status: "idle" });
    assert.equal(f.calls.length, 1, "no second summary call after final");
    assert.equal(await runs(), runsBefore, "an idle run writes no pipeline_runs row");
  } finally { f.restore(); }
});

// --- QA (STO-254 review): each game below is new, carded with SGA, and on today's slate. ---
let seq = 10;
/** A carded game on today's slate (SGA's card), with this ESPN event id, between two new teams. Unless `noTeamIds`,
 *  the teams get ESPN ids "<n>1" (home) and "<n>2" (away); the summary bodies are rewritten to match with `as()`. */
async function cardedGame(id: string, event: string, opts: { noTeamIds?: boolean; status?: string; tipAgo?: string } = {}) {
  const n = seq++, L = String.fromCharCode(55 + n);   // 10 → A, 11 → B…
  await db!.query(`
    insert into teams (id, league, name, abbr) values (${n * 10 + 1},'nba','H${n}','HQ${L}'), (${n * 10 + 2},'nba','A${n}','AQ${L}');
    ${opts.noTeamIds ? "" : `insert into external_ids (source, kind, league, external_id, team_id) values ('espn','team','nba','${n}1',${n * 10 + 1}), ('espn','team','nba','${n}2',${n * 10 + 2});`}
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at, status) values
      ('${id}','nba',storyline_today(),${n * 10 + 1},${n * 10 + 2}, now() - interval '${opts.tipAgo ?? "60 minutes"}','${opts.status ?? "in_progress"}');
    insert into external_ids (source, kind, league, external_id, game_id) values ('espn','game','nba','${event}','${id}');
    insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
      values ('a9000000-0000-0000-0000-0000000${n}d00','nba','${id}','player_stat','x','${SGA}','points',30,40,61,'open',now());
    insert into cards (id, slate_date, sort_key, game_id, subject, player_id, team_id, market_id, blurb)
      values ('a9000000-0000-0000-0000-0000000${n}c00', storyline_today(), ${n}, '${id}', 'player', '${SGA}', 2, 'a9000000-0000-0000-0000-0000000${n}d00', 'b');`);
  return (body: any) => {   // this game's teams on ESPN's side of a summary
    for (const c of body.header.competitions[0].competitors) c.team.id = `${n}${c.homeAway === "home" ? 1 : 2}`;
    return body;
  };
}
/** ESPN answering each event id with its own body; unknown events 404. */
function useEspnByEvent(bodies: Record<string, object>) {
  return installFetch((url) => {
    if (!url.pathname.endsWith("/summary")) return undefined;
    const b = bodies[url.searchParams.get("event") ?? ""];
    return b ? json(b) : new Response("not found", { status: 404 });
  });
}
const liveRow = async (id: string) => (await db!.query(`select home_score, away_score, period, period_label, phase from game_live where game_id = $1`, [id])).rows[0];
const done = (id: string) => db!.query(`update games set status = 'final' where id = $1; insert into game_live (game_id, home_score, away_score, period_label, phase) values ($1, 0, 0, 'FINAL', 'final') on conflict (game_id) do update set phase = 'final'`.replace("$1", `'${id}'`).replace("$1", `'${id}'`));

// Attacks: ESPN's pre-tip summary (status scheduled, period 0) for one game breaking the run for every other game.
test("a summary still pre-game at tip-off (period 0) writes no Q0 row and doesn't stop the next game's stats", { skip }, async () => {
  const PRE = "a9000000-0000-0000-0000-0000000001e1", NEXT = "a9000000-0000-0000-0000-0000000001e2";
  const asPre = await cardedGame(PRE, "401910201", { tipAgo: "2 minutes" });      // polled first (earlier tip-off)...
  const asNext = await cardedGame(NEXT, "401910202", { tipAgo: "1 minute" });     // ...then this one
  const pre = asPre(live());
  pre.header.competitions[0].status = { period: 0, type: { name: "STATUS_SCHEDULED" } };
  pre.header.competitions[0].competitors.forEach((c: any) => { c.score = "0"; });
  delete pre.boxscore;
  const f = useEspnByEvent({ "401910201": pre, "401910202": asNext(live()) });
  try {
    await runLiveStats(db!).catch(() => {});
    assert.notEqual((await liveRow(PRE))?.period_label, "Q0", "a game that hasn't tipped isn't shown as Q0 live");
    assert.deepEqual(await liveRow(NEXT), { home_score: 76, away_score: 69, period: 3, period_label: "Q3", phase: "live" },
      "one game's bad summary must not stop the others (liveStats.ts header)");
  } finally { f.restore(); await done(PRE); await done(NEXT); }
});

// Attacks: the team check silently skipped when our teams have no ESPN id, so a wrong event id paints another game's score.
test("a game whose teams have no ESPN ids doesn't take an unverified event's score", { skip }, async () => {
  const G = "a9000000-0000-0000-0000-0000000002e1";
  await cardedGame(G, "401910133", { noTeamIds: true });            // some other game, but the event id is OKC @ CHA's
  const f = useEspnByEvent({ "401910133": live() });
  try {
    await runLiveStats(db!).catch(() => {});
    assert.equal(await liveRow(G), undefined, "OKC @ CHA's 76-69 written onto another game with no team check");
  } finally { f.restore(); await done(G); }
});

// Attacks: a final summary with no box score marking the game final, so the carded players' final lines are never written.
test("a final summary without a box score doesn't freeze the game before the final box score is written", { skip }, async () => {
  const G = "a9000000-0000-0000-0000-0000000003e1";
  const as = await cardedGame(G, "401910203", { status: "final" });
  const bare = as(structuredClone(fixture("espn-summary-401910133-final.json")));
  delete bare.boxscore;
  const f = useEspnByEvent({ "401910203": bare });
  try {
    await runLiveStats(db!).catch(() => {});
    f.restore();
    const g = useEspnByEvent({ "401910203": as(structuredClone(fixture("espn-summary-401910133-final.json"))) });
    try {
      await runLiveStats(db!).catch(() => {});
      const sga = (await db!.query(`select points from player_live where game_id = $1 and player_id = $2`, [G, SGA])).rows[0];
      assert.equal(sga?.points, 20, "SGA's final line is never written: the game was frozen as final with no players");
    } finally { g.restore(); }
  } finally { f.restore(); await done(G); }
});

// Attacks: acceptance criterion "never more than 2 minutes behind ESPN": the shipped schedule must poll at least every 2 minutes, all evening.
test("the shipped live-stats poll runs every 15 seconds, and one summary's deadline fits inside it (STO-264)", { skip }, async () => {
  const jobs = await optionalScheduledJobs(db!, { post: async () => {} }, async () => {});
  const every = jobs.find((j) => j.job.name === "live_stats")!.everySeconds!;
  assert.equal(every, 15);
  const { rows: [cfg] } = await db!.query(`select config_int('live_stats_deadline_seconds') as s`);
  assert.ok(cfg.s < every, `a run (deadline ${cfg.s}s) finishes before the next poll is due, so none are skipped`);
});

test("summaries are fetched together, each with live_stats_deadline_seconds, so one slow game can't hold up the run", { skip }, async () => {
  const G1 = "a9000000-0000-0000-0000-0000000004e1", G2 = "a9000000-0000-0000-0000-0000000004e2";
  const as1 = await cardedGame(G1, "401910401", {});
  const as2 = await cardedGame(G2, "401910402", {});
  const asked: [string, number][] = [];
  let inFlight = 0, most = 0;
  const getSummary = async (id: string, deadlineMs: number) => {
    asked.push([id, deadlineMs]); inFlight++; most = Math.max(most, inFlight);
    await new Promise((r) => setTimeout(r, 20));
    inFlight--;
    if (id === "401910401") throw new Error("deadline passed");
    return parseLiveSummary(as2(live()));
  };
  try {
    const r = await runLiveStats(db!, { getSummary });
    assert.equal(most, 2, "both summaries were in flight at once");
    assert.deepEqual(asked.map(([, d]) => d), [12_000, 12_000]);
    assert.ok(r.status === "ok" && r.failed.some((f) => /deadline passed/.test(f)));
    assert.equal((await liveRow(G2))?.period_label, "Q3", "the slow game's failure didn't stop the other");
  } finally { await done(G1); await done(G2); }
});

test("a game still running at the 03:00 rollover (yesterday's slate) still gets its final box score, then stops", { skip }, async () => {
  const G = "a9000000-0000-0000-0000-0000000005e1";
  const as = await cardedGame(G, "401910501", {});
  await db!.query(`update games set slate_date = storyline_today() - 1 where id = $1`, [G]);
  await db!.query(`update cards set slate_date = storyline_today() - 1 where game_id = $1`, [G]);
  const f = useEspnByEvent({ "401910501": as(structuredClone(fixture("espn-summary-401910133-final.json"))) });
  try {
    await runLiveStats(db!);
    assert.equal((await liveRow(G))?.phase, "final");
    const calls = f.calls.length;
    await runLiveStats(db!);
    assert.equal(f.calls.filter((u) => u.includes("401910501")).length, calls, "not polled again once final is written");
  } finally { f.restore(); await done(G); }
});
