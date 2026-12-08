// The game-status poll end to end (STO-199): real Postgres, the real ESPN client over a mocked fetch.
// The scoreboard is the recorded Nov 13 2026 response (espn-scoreboard-20261113.json), copied once per game with only
// the event id and status.type.name changed: the parser reads nothing else from the status (sources/espn.ts mapStatus).

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { runGameStatus } from "../src/jobs/gameStatus.js";
import type { Db } from "../src/lib/db.js";
import { freshDb } from "./helpers/testDb.js";
import { fixture, installFetch, json } from "./helpers/mockFetch.js";

const skip = !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL to run integration tests";
const G = (i: number) => `a7000000-0000-0000-0000-0000000000e${i}`;

let db: Db | null = null;

/** ESPN's scoreboard listing these events, each with this status name. `fail` makes the scoreboard answer 500. */
function useEspn(events: Record<string, string>, fail = false) {
  const base = (fixture("espn-scoreboard-20261113.json") as { events: Record<string, unknown>[] }).events[0]!;
  return installFetch((url) => {
    if (!url.pathname.endsWith("/scoreboard")) return undefined;
    if (fail) return json({ error: "down" }, 500);
    return json({ events: Object.entries(events).map(([id, name]) => ({ ...base, id, status: { type: { name } } })) });
  });
}
const status = async (i: number) => (await db!.query(`select status::text s from games where id = $1`, [G(i)])).rows[0].s;
const lastRun = async () => (await db!.query(`select status, outputs from pipeline_runs where job = 'game_status' order by id desc limit 1`)).rows[0];

before(async () => {
  db = await freshDb("storyline_game_status_test");
  if (!db) return;
  // Six games tonight, each its own pair of teams (a matchup is one game per slate).
  const teams = Array.from({ length: 12 }, (_, i) => `(${i + 1},'nba','T${i + 1}','X${String.fromCharCode(65 + i)}')`).join(",");
  await db.query(`insert into teams (id, league, name, abbr) values ${teams}`);
  const game = (i: number, tip: string, st: string) =>
    `('${G(i)}','nba',storyline_today(),${2 * i - 1},${2 * i},${tip},'${st}')`;
  await db.query(`insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at, status) values
    ${game(1, "now() - interval '30 minutes'", "scheduled")},
    ${game(2, "now() - interval '3 hours'", "in_progress")},
    ${game(3, "now() - interval '4 hours'", "final")},
    ${game(4, "now() - interval '10 minutes'", "scheduled")},
    ${game(5, "now() - interval '5 minutes'", "scheduled")},
    ${game(6, "now() + interval '2 hours'", "scheduled")}`);
  for (const i of [1, 2, 3, 5, 6]) {
    await db.query(`insert into external_ids (source, kind, league, external_id, game_id) values ('espn','game','nba',$1,$2)`, [`ev${i}`, G(i)]);
  }
});
after(async () => { await db?.end(); });

test("before any game tips off, a run asks ESPN nothing", { skip }, async () => {
  await db!.query(`update games set tip_off_at = tip_off_at + interval '1 day'`);
  const f = useEspn({});
  try {
    const r = await runGameStatus(db!);
    assert.equal(r.active, 0);
    assert.deepEqual(f.calls, []);
    assert.equal((await lastRun()).status, "ok", "the idle run is still recorded");
  } finally {
    f.restore();
    await db!.query(`update games set tip_off_at = tip_off_at - interval '1 day'`);
  }
});

test("tipped-off games follow ESPN: halftime is in progress, final is final; a final game is never reopened", { skip }, async () => {
  const f = useEspn({ ev1: "STATUS_HALFTIME", ev2: "STATUS_FINAL", ev3: "STATUS_IN_PROGRESS", ev5: "STATUS_SCHEDULED", ev6: "STATUS_IN_PROGRESS" });
  try {
    const r = await runGameStatus(db!);
    assert.equal(r.active, 4, "games 1, 2, 4 and 5: tipped off and not over (3 is final, 6 hasn't tipped)");
    assert.deepEqual(r.changed, ["XD @ XC: in_progress → final", "XB @ XA: scheduled → in_progress"], "in tip-off order");
    assert.deepEqual(r.missing, ["XH @ XG"], "game 4 has no ESPN event id");
    assert.equal(f.calls.length, 1, "one scoreboard call for the slate");
    assert.equal(await status(1), "in_progress");
    assert.equal(await status(2), "final");
    assert.equal(await status(3), "final", "ESPN saying in progress can't reopen a final game");
    assert.equal(await status(5), "scheduled", "a late start stays scheduled until ESPN says it started");
    assert.equal(await status(6), "scheduled", "a game that hasn't tipped off isn't touched");
  } finally { f.restore(); }
});

test("a started game never goes back to scheduled, even when ESPN's status reads that way (a delay, or a name we don't know)", { skip }, async () => {
  const f = useEspn({ ev1: "STATUS_DELAYED", ev2: "STATUS_FINAL", ev5: "STATUS_SCHEDULED" });
  try {
    const r = await runGameStatus(db!);
    assert.equal(await status(1), "in_progress");
    assert.deepEqual(r.changed, []);
  } finally { f.restore(); }
});

test("a re-run with nothing new changes nothing", { skip }, async () => {
  const f = useEspn({ ev1: "STATUS_IN_PROGRESS", ev2: "STATUS_FINAL", ev5: "STATUS_SCHEDULED" });
  try {
    const before = (await db!.query(`select id, status, updated_at from games order by id`)).rows;
    const r = await runGameStatus(db!);
    assert.deepEqual(r.changed, []);
    assert.deepEqual((await db!.query(`select id, status, updated_at from games order by id`)).rows, before);
  } finally { f.restore(); }
});

test("the game shows on cards: card_feed reads live, then final_pending", { skip }, async () => {
  await db!.query(`
    insert into players (id, league, full_name, team_id) values ('a7000000-0000-0000-0000-0000000000b1','nba','P',1);
    insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
      values ('a7000000-0000-0000-0000-0000000000a1','nba','${G(1)}','player_stat','m','a7000000-0000-0000-0000-0000000000b1','points',10,40,61,'open',now());
    insert into cards (id, slate_date, sort_key, game_id, subject, player_id, market_id, blurb)
      values ('a7000000-0000-0000-0000-0000000000c1', storyline_today(), 1, '${G(1)}', 'player', 'a7000000-0000-0000-0000-0000000000b1', 'a7000000-0000-0000-0000-0000000000a1', 'b');`);
  const state = async () => (await db!.query(`select state::text s from card_feed where id = 'a7000000-0000-0000-0000-0000000000c1'`)).rows[0].s;
  assert.equal(await state(), "live");
  const f = useEspn({ ev1: "STATUS_FINAL" });
  try {
    await runGameStatus(db!);
    assert.equal(await state(), "final_pending");
  } finally { f.restore(); }
});

test("ESPN down: the run fails, is recorded, and no status changes", { skip }, async () => {
  await db!.query(`update games set status = 'scheduled' where id = $1`, [G(5)]);
  const before = (await db!.query(`select id, status from games order by id`)).rows;
  const f = useEspn({}, true);
  try {
    await assert.rejects(runGameStatus(db!));
    assert.equal((await lastRun()).status, "failed");
    assert.deepEqual((await db!.query(`select id, status from games order by id`)).rows, before);
  } finally { f.restore(); }
});
