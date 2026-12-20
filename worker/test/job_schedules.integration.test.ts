// STO-112 / STO-117: the story, curate and publish schedules against real Postgres. A missing row must skip only that job
// and alert, never stop the worker or the other jobs (the Nov 18 crash-loop, STO-106). Requires TEST_DATABASE_URL.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "../src/lib/db.js";
import { loadConfig } from "../src/lib/config.js";
import { optionalScheduledJobs, scheduledJobs, onDemandJobs, afterStory, contextXJob, publishWatchJob } from "../src/jobs/index.js";
import { nextRunEt } from "../src/scheduler.js";
import { freshDb } from "./helpers/testDb.js";

const skip = !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL to run integration tests";
let db: Db | null = null;
before(async () => { db = await freshDb("storyline_job_schedules_test"); });
after(async () => { await db?.end(); });

const feed = { post: async () => {} };
const alerts: string[] = [];
const alert = async (m: string) => { alerts.push(m); };
const names = (s: { job: { name: string } }[]) => s.map((x) => x.job.name);

test("the real database runs the chain in order, publishes before 7 AM ET, and retries every hour until 6 PM (STO-194, STO-202)", { skip }, async () => {
  alerts.length = 0;
  const boot = await loadConfig(db!);
  const all = [...scheduledJobs(boot, feed, alert), ...await optionalScheduledJobs(db!, feed, alert)];
  assert.deepEqual(names(all), ["ingest", "context:espn", "price_poll", "ingest:watch", "context:x", "story", "curate", "publish", "publish:watch", "settle", "game_status", "pick_feed", "live_stats"]);
  assert.deepEqual(alerts, []);
  assert.equal(all.find((s) => s.job.name === "live_stats")!.everySeconds, 15, "the live-stats poll runs every 15s, for the game clock (STO-264)");
  const runsOn = (name: string, fromIso: string, toIso: string) => {   // every run of a job between two instants
    const pattern = all.find((s) => s.job.name === name)!.pattern!;
    const out: number[] = [];
    for (let t = nextRunEt(pattern, new Date(fromIso)); t && t.getTime() < new Date(toIso).getTime(); t = nextRunEt(pattern, t)) out.push(t.getTime());
    return out;
  };
  const day = ["2026-11-25T05:00:00Z", "2026-11-26T05:00:00Z"] as const;   // midnight to midnight ET
  const [ingest, espn, x, story, curate, publish] = ["ingest", "context:espn", "context:x", "story", "curate", "publish"].map((n) => runsOn(n, ...day)) as [number[], number[], number[], number[], number[], number[]];
  assert.ok(ingest[0]! < espn[0]! && espn[0]! < x[0]! && x[0]! < story[0]! && story[0]! < curate[0]! && curate[0]! < publish[0]!, "6 AM: ingest, ESPN, X, story, curate, publish in order");
  assert.ok(publish[0]! < new Date("2026-11-25T12:00:00Z").getTime(), "cards are live before 7 AM ET");
  assert.equal(x.length, 1, "the X search stays once a day");
  assert.equal(publish.length, 13, "publish runs every hour 6 AM-6 PM");
  for (let h = 0; h < publish.length; h++) {
    const hourIngest = ingest.filter((t) => t <= espn[h]!).at(-1)!;
    assert.ok(publish[h]! - hourIngest < 60 * 60_000 && hourIngest < espn[h]! && espn[h]! < story[h]! && story[h]! < curate[h]! && curate[h]! < publish[h]!,
      `retry ${h}: the hour's ingest, then ESPN, story, curate, publish, all inside the hour`);
  }
  assert.ok(publish.at(-1)! < new Date("2026-11-25T24:00:00Z").getTime(), "the last retry is done before 7 PM ET, the usual first tip-off");
  assert.ok(ingest.some((t) => t > new Date("2026-11-26T02:00:00Z").getTime()), "ingest keeps an evening run for tip-off and injury changes");
  const [watch] = runsOn("publish:watch", ...day);
  assert.equal(watch, new Date("2026-11-25T17:00:00Z").getTime(), "the publish watch checks once, at noon ET");
});

test("a missing schedule row skips only that job and alerts; the worker's startup config and the other jobs are unaffected", { skip }, async () => {
  alerts.length = 0;
  await db!.query(`delete from app_config where key = 'story_schedule_et'`);   // this file's database is its own
  const boot = await loadConfig(db!);                                          // what every job reads at startup: still loads
  assert.equal(boot.cardsPerDay, 10);
  const optional = await optionalScheduledJobs(db!, feed, alert);
  assert.deepEqual(names(optional), ["ingest:watch", "context:x", "curate", "publish", "publish:watch", "settle", "game_status", "pick_feed", "live_stats"]);
  assert.equal(alerts.length, 1);
  assert.match(alerts[0]!, /story is not scheduled: missing story_schedule_et/);
});

test("a missing X schedule row skips only the X search and alerts; story still runs without X", { skip }, async () => {
  alerts.length = 0;
  await db!.query(`delete from app_config where key = 'context_x_schedule_et'`);
  const optional = await optionalScheduledJobs(db!, feed, alert);
  assert.ok(!names(optional).includes("context:x"));
  assert.ok(alerts.some((a) => /context:x is not scheduled: missing context_x_schedule_et/.test(a)));
  assert.ok(alerts.some((a) => /story is not scheduled/.test(a)), "story (deleted in the test above) alerts too");
});

test("the scheduled X job makes no Grok call while the flag is off, whatever the key says", { skip }, async () => {
  await db!.query(`update feature_flags set enabled = false where key = 'context_x'`);
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => { calls++; throw new Error("no network in tests"); }) as typeof fetch;
  try {
    const xjob = contextXJob(alert, feed, undefined, { XAI_API_KEY: "k" });
    assert.deepEqual(await xjob.run(db!), { status: "off", slateDate: (await db!.query(`select storyline_today()::text as d`)).rows[0].d });
    assert.equal(calls, 0);
  } finally { globalThis.fetch = real; }
});

test("a malformed schedule row is skipped the same way, for curate and publish too", { skip }, async () => {
  alerts.length = 0;
  await db!.query(`delete from app_config where key in ('curate_schedule_et', 'publish_schedule_et')`);
  assert.deepEqual(names(await optionalScheduledJobs(db!, feed, alert)), ["ingest:watch", "publish:watch", "settle", "game_status", "pick_feed", "live_stats"]);
  for (const j of ["context:x", "story", "curate", "publish"]) assert.equal(alerts.filter((a) => new RegExp(`${j} is not scheduled`).test(a)).length, 1, `${j} alerts once`);
  // The database refuses a bad shape on write; a value that passes the shape but croner can't parse is caught by the loader.
  await db!.query(`insert into app_config (key, value, value_type, is_public, description) values ('curate_schedule_et', '"99 99 * * *"', 'string', false, 'x')`);
  alerts.length = 0;
  assert.deepEqual(names(await optionalScheduledJobs(db!, feed, alert)), ["ingest:watch", "publish:watch", "settle", "game_status", "pick_feed", "live_stats"]);
  assert.ok(alerts.some((a) => /curate is not scheduled: curate_schedule_et/.test(a)));
});

test("a missing settlement schedule row skips only settlement and alerts, so a bad setting can't crash-loop the worker", { skip }, async () => {
  await db!.query(`update app_config set value = '"*/5 * * * *"' where key = 'settlement_schedule_et'`);   // present first, so the next line is the only change
  await db!.query(`delete from app_config where key = 'settlement_schedule_et'`);
  alerts.length = 0;
  const boot = await loadConfig(db!);
  assert.ok(boot.cardsPerDay > 0, "startup config still loads");
  assert.ok(!names(await optionalScheduledJobs(db!, feed, alert)).includes("settle"));
  assert.ok(alerts.some((a) => /settle is not scheduled: missing settlement_schedule_et/.test(a)));
});

test("a failing alert webhook can't stop the loader", { skip }, async () => {
  const out = await optionalScheduledJobs(db!, feed, async () => { throw new Error("webhook down"); });
  assert.ok(Array.isArray(out));
});

// ---------------------------------------------------------------- curate refuses to run unless today's story run succeeded

test("scheduled curate runs only when the latest story run for today is ok; otherwise it alerts and runs nothing", { skip }, async () => {
  const today = (await db!.query(`select storyline_today()::text as d`)).rows[0].d;
  let ran = 0;
  const inner = { name: "curate", run: async () => { ran++; return { status: "ok" }; } };
  const guarded = afterStory(inner, alert);
  const story = (status: string, date = today) => db!.query(`insert into pipeline_runs (job, slate_date, status) values ('story', $1, $2)`, [date, status]);

  alerts.length = 0;
  await guarded.run(db!);
  assert.equal(ran, 0, "no story run at all");
  await story("ok", "2000-01-01");
  await guarded.run(db!);
  assert.equal(ran, 0, "a story run for another day doesn't count");
  await story("failed");
  await guarded.run(db!);
  assert.equal(ran, 0, "a failed story run");
  await story("running");
  await guarded.run(db!);
  assert.equal(ran, 0, "a story run still in progress");
  assert.equal(alerts.length, 4, "every refusal alerts");
  assert.match(alerts[2]!, /story run is failed/);

  await story("ok");
  assert.deepEqual(await guarded.run(db!), { status: "ok" });
  assert.equal(ran, 1, "an ok story run lets it through");
  await story("failed");
  await guarded.run(db!);
  assert.equal(ran, 1, "the latest story run decides (a later failed re-run blocks)");
  const curateRuns = await db!.query(`select 1 from pipeline_runs where job = 'curate'`);
  assert.equal(curateRuns.rowCount, 0, "a refused run leaves no curate run behind");
});

// ---------------------------------------------------------------- the morning retry does nothing once the day has cards (STO-194)
// The real scheduled story/curate are guarded, yesterday's cards don't count, and by-hand curate isn't guarded.
test("the real scheduled story and curate skip once today has cards; yesterday's cards don't count; by-hand curate still runs", { skip }, async () => {
  const today = (await db!.query(`select storyline_today()::text as d`)).rows[0].d;
  const yesterday = (await db!.query(`select (storyline_today() - 1)::text as d`)).rows[0].d;
  await db!.query(`delete from app_config where key in ('story_schedule_et', 'curate_schedule_et', 'publish_schedule_et')`);   // earlier tests removed or broke them
  for (const [k, v] of [["story_schedule_et", "25 6,8 * * *"], ["curate_schedule_et", "35 6,8 * * *"], ["publish_schedule_et", "50 6,8 * * *"]])
    await db!.query(`insert into app_config (key, value, value_type, is_public, description) values ($1, to_jsonb($2::text), 'string', false, 'x')`, [k, v]);
  const sched = await optionalScheduledJobs(db!, feed, alert);
  const job = (name: string) => sched.find((s) => s.job.name === name)!.job;
  const runRows = async () => (await db!.query(`select count(*)::int as n from pipeline_runs`)).rows[0].n as number;
  const card = async (day: string, n: number) => {
    const game = `a8000000-0000-0000-0000-00000000000${n}`, player = `a8000000-0000-0000-0000-00000000001${n}`, market = `a8000000-0000-0000-0000-00000000002${n}`;
    await db!.query(`
      insert into teams (id, league, name, abbr) values (8${n}1,'nba','A${n}','${n === 1 ? 'CCC' : 'EEE'}'), (8${n}2,'nba','B${n}','${n === 1 ? 'DDD' : 'FFF'}') on conflict do nothing;
      insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at) values ('${game}','nba','${day}',8${n}1,8${n}2, now() + interval '6 hours');
      insert into players (id, league, full_name, team_id) values ('${player}','nba','P${n}',8${n}1);
      insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
        values ('${market}','nba','${game}','player_stat','m${n}','${player}','points',20,40,61,'open',now());
      insert into cards (slate_date, sort_key, game_id, subject, player_id, market_id, blurb) values ('${day}', 1, '${game}', 'player', '${player}', '${market}', 'b');`);
  };

  await db!.query(`delete from cards`);
  await card(yesterday, 1);
  alerts.length = 0;
  const before0 = await runRows();
  const r0 = await job("curate").run(db!) as { status: string };
  assert.equal(r0.status, "skipped_no_props", "only yesterday has cards (and props): today's scheduled curate doesn't skip as published");
  assert.equal(await runRows(), before0, "and writes nothing");

  await card(today, 2);
  alerts.length = 0;
  const before1 = await runRows();
  assert.equal((await job("story").run(db!) as { status: string }).status, "skipped_already_published");
  assert.equal((await job("curate").run(db!) as { status: string }).status, "skipped_already_published");
  assert.equal((await job("publish").run(db!) as { status: string }).status, "already_published");
  assert.equal(await runRows(), before1, "no pipeline_runs row from any guarded run");
  assert.deepEqual(alerts, [], "a published day's retries are silent");

  await db!.query(`delete from story_shortlist where slate_date = $1`, [today]);
  const byHand = onDemandJobs(feed, alert).find((j) => j.name === "curate")!;
  assert.equal((await byHand.run(db!) as { status: string }).status, "no_shortlist", "by hand, curate runs even though today has cards");
  assert.equal(await runRows(), before1 + 1, "and it records its run");
  await db!.query(`delete from cards`);
});

// ---------------------------------------------------------------- the hourly catch-up waits quietly for props (STO-202)
test("while today has no open prop on an untipped game, the scheduled ESPN pull, story, curate and publish do nothing and say nothing", { skip }, async () => {
  const today = (await db!.query(`select storyline_today()::text as d`)).rows[0].d;
  await db!.query(`delete from cards; delete from markets; delete from app_config where key in ('story_schedule_et', 'curate_schedule_et', 'publish_schedule_et')`);   // earlier tests left open props
  for (const [k, v] of [["story_schedule_et", "25 6-18 * * *"], ["curate_schedule_et", "35 6-18 * * *"], ["publish_schedule_et", "50 6-18 * * *"]])
    await db!.query(`insert into app_config (key, value, value_type, is_public, description) values ($1, to_jsonb($2::text), 'string', false, 'x')`, [k, v]);
  const sched = [...scheduledJobs(await loadConfig(db!), feed, alert), ...await optionalScheduledJobs(db!, feed, alert)];
  const job = (name: string) => sched.find((s) => s.job.name === name)!.job;
  const runRows = async () => (await db!.query(`select count(*)::int as n from pipeline_runs`)).rows[0].n as number;
  const chain = ["context:espn", "story", "curate", "publish"];
  const game = "a9000000-0000-0000-0000-000000000001", player = "a9000000-0000-0000-0000-000000000011";
  await db!.query(`
    insert into teams (id, league, name, abbr) values (891,'nba','G1','GGG'), (892,'nba','H1','HHH') on conflict do nothing;
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at) values ('${game}','nba','${today}',891,892, now() - interval '1 hour');
    insert into players (id, league, full_name, team_id) values ('${player}','nba','P9',891);
    insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
      values ('a9000000-0000-0000-0000-000000000021','nba','${game}','player_stat','m9','${player}','points',20,40,61,'open',now());`);

  alerts.length = 0;
  const before = await runRows();
  for (const name of chain) assert.equal((await job(name).run(db!) as { status: string }).status, "skipped_no_props", `${name}: the only prop is on a game that has tipped`);
  assert.equal(await runRows(), before, "no pipeline_runs row");
  assert.deepEqual(alerts, [], "and no alert, every hour of a late-listing day");

  await db!.query(`update games set tip_off_at = now() + interval '6 hours' where id = $1`, [game]);   // props listed for a game still to come
  const r = await job("curate").run(db!) as { status: string };
  assert.equal(r.status, "skipped_no_story", "with a prop listed, curate gets past the wait (and afterStory refuses: no story run yet)");
  await db!.query(`delete from markets where game_id = $1`, [game]);
  await db!.query(`delete from games where id = $1`, [game]);
});

test("the publish watch alerts once on a game day with no cards, and never on a day with cards or no games", { skip }, async () => {
  const today = (await db!.query(`select storyline_today()::text as d`)).rows[0].d;
  await db!.query(`delete from cards; delete from markets`);
  await db!.query(`delete from games where slate_date = $1`, [today]);
  const watch = publishWatchJob(alert);
  alerts.length = 0;
  assert.deepEqual(await watch.run(db!), { state: "no_games" });
  assert.deepEqual(alerts, [], "a day with no games is quiet");

  const game = "aa000000-0000-0000-0000-000000000001";
  await db!.query(`insert into teams (id, league, name, abbr) values (893,'nba','I1','III'), (894,'nba','J1','JJJ') on conflict do nothing;
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at) values ('${game}','nba','${today}',893,894, now() + interval '6 hours');`);
  assert.deepEqual(await watch.run(db!), { state: "empty", games: 1, openProps: 0, alerted: true });
  assert.equal(alerts.length, 1);
  assert.match(alerts[0]!, /no stories published yet .*1 game on the slate, 0 open props/);
  assert.match(alerts[0]!, /hasn't listed props/);
  assert.deepEqual(await watch.run(db!), { state: "empty", games: 1, openProps: 0, alerted: false }, "a second run the same day stays quiet");
  assert.equal(alerts.length, 1);

  const player = "aa000000-0000-0000-0000-000000000011", market = "aa000000-0000-0000-0000-000000000021";
  await db!.query(`insert into players (id, league, full_name, team_id) values ('${player}','nba','P10',893);
    insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
      values ('${market}','nba','${game}','player_stat','m10','${player}','points',20,40,61,'open',now());
    insert into cards (slate_date, sort_key, game_id, subject, player_id, market_id, blurb) values ('${today}', 1, '${game}', 'player', '${player}', '${market}', 'b');`);
  assert.deepEqual(await watch.run(db!), { state: "published", cards: 1 });
  assert.equal(alerts.length, 1, "a day with cards is quiet");
  await db!.query(`delete from cards; delete from markets`);
  await db!.query(`delete from games where id = $1`, [game]);
});
