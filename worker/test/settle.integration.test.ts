// The settlement job end to end (STO-13): real Postgres, the real Kalshi client over a mocked fetch.
// kalshi-tickers-settle.json is derived from the recorded poll response (same shape), with the statuses and results
// a finished game can produce: finalized yes / no / scalar, a finalized word we don't know, a finalized empty result,
// and a determined result that is not final yet.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import type pg from "pg";
import { runSettlement, type SettleSummary } from "../src/jobs/settle.js";
import { runJob } from "../src/scheduler.js";
import { settleJob } from "../src/jobs/index.js";
import type { Db } from "../src/lib/db.js";
import type { MarketSource } from "../src/sources/types.js";
import type { KalshiMarket } from "../src/sources/kalshi.js";
import { freshDb } from "./helpers/testDb.js";
import { fixture, installFetch, json, type Route } from "./helpers/mockFetch.js";

const skip = !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL to run integration tests";
const P = "KXNBAPTS-26NOV13MILORL-";
const T = { YES: P + "ORLABLACK0-25", NO: P + "ORLABLACK0-20", VOID: P + "MILKKUZMA18-20", UNKNOWN: P + "MILKKUZMA18-15",
            EMPTY: P + "MILKKUZMA18-10", DETERMINED: P + "ORLABLACK0-15", MISSING: P + "MILKKUZMA18-05", LATER: P + "ORLABLACK0-30" } as const;
type Name = keyof typeof T;
const NAMES = Object.keys(T) as Name[];
const mid = (n: Name) => `md5('${n}')::uuid`;
const USER = (i: number) => `a6000000-0000-0000-0000-00000000000${i}`;   // 1 picks yes everywhere, 2 picks no
const GAME_NOW = "a6000000-0000-0000-0000-0000000000e1";                  // tipped off before the run
const GAME_LATER = "a6000000-0000-0000-0000-0000000000e2";                 // tips off tomorrow
const card = (i: number) => `a6000000-0000-0000-0000-0000000000c${i}`;

let db: Db | null = null;
let alerts: string[] = [];
const alert = async (m: string) => { alerts.push(m); };
let restore = () => {};
let calls: string[] = [];
const posts: string[] = [];
const feed = { post: async (t: string) => { posts.push(t); } };

/** Kalshi's GET /markets?tickers=… from the derived fixture; `edit` changes what Kalshi says per ticker, `error` makes it fail. */
function kalshiRoute(opts: { edit?: Record<string, Partial<KalshiMarket>>; error?: number } = {}): Route {
  return (url) => {
    if (url.hostname !== "external-api.kalshi.com" || !url.searchParams.has("tickers")) return undefined;
    if (opts.error) return json({ error: "down" }, opts.error);
    const wanted = new Set(url.searchParams.get("tickers")!.split(","));
    const body = fixture("kalshi-tickers-settle.json") as { markets: KalshiMarket[] };
    return json({ cursor: "", markets: body.markets.filter((m) => wanted.has(m.ticker)).map((m) => ({ ...m, ...opts.edit?.[m.ticker] })) });
  };
}
function useKalshi(opts?: Parameters<typeof kalshiRoute>[0]) {
  restore();
  const f = installFetch(kalshiRoute(opts));
  calls = f.calls;
  restore = f.restore;
}
const asked = () => calls.flatMap((u) => new URL(u).searchParams.get("tickers")?.split(",") ?? []);

const run = () => runSettlement(db!, { alert });
const balance = async (i: number) => Number((await db!.query(`select balance_cents from wallet_balances where user_id = $1`, [USER(i)])).rows[0].balance_cents);
const ledger = async (type: string) => Number((await db!.query(`select count(*) n from ledger_entries where type = $1`, [type])).rows[0].n);
const pickStatus = async (n: Name, i: number) => (await db!.query(`select status from picks where market_id = ${mid(n)} and user_id = $1`, [USER(i)])).rows[0].status;

async function asUser(i: number, sql: string) {
  const c = await db!.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [USER(i)]);
    await c.query(sql);
    await c.query("commit");
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
}

before(async () => {
  db = await freshDb("storyline_settle_test");
  if (!db) return;
  await db.query(`
    insert into teams (id, league, name, abbr) values (1,'nba','A','AAA'), (2,'nba','B','BBB');
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at) values
      ('${GAME_NOW}','nba',storyline_today(),1,2, now() + interval '6 hours'),
      ('${GAME_LATER}','nba',storyline_today() + 1,2,1, now() + interval '30 hours');`);
  for (const [i, n] of NAMES.entries()) {
    const game = n === "LATER" ? GAME_LATER : GAME_NOW;
    const player = `a6000000-0000-0000-0000-0000000000b${i}`;   // a card per player per day
    await db.query(`
      insert into players (id, league, full_name, team_id) values ('${player}','nba','Player ${n}',1);
      insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
        values (${mid(n)},'nba','${game}','player_stat','${n} market','${player}','points',${10 + i},40,61,'open',now());
      insert into external_ids (source, kind, league, external_id, market_id) values ('kalshi','market','nba','${T[n]}',${mid(n)});
      insert into cards (id, slate_date, sort_key, game_id, subject, player_id, market_id, blurb)
        values ('${card(i)}', storyline_today(), ${i}, '${game}', 'player', '${player}', ${mid(n)}, 'b');`);
  }
  for (const i of [1, 2]) {
    await db.query(`insert into auth.users (id) values ('${USER(i)}')`);
    await asUser(i, `select create_profile('Settler${i}')`);
    for (const k of NAMES.keys()) await asUser(i, `select place_pick('${card(k)}', '${i === 1 ? "yes" : "no"}')`);
  }
  // The games have now tipped off (picks could only be placed before).
  await db.query(`update games set tip_off_at = now() - interval '3 hours' where id = '${GAME_NOW}'`);
  useKalshi();
});
after(async () => { restore(); await db?.end(); });

test("first run pays Yes, No and void exactly; an unknown result alerts and pays nothing; a determined result waits", { skip }, async () => {
  const before1 = await balance(1), before2 = await balance(2);   // both staked $5 on 8 cards
  alerts.length = 0;
  const r = await run();

  // YES market: yes pick wins $5 at 40¢ = $12.50; no pick loses. NO market: no pick wins $5 at 61¢ = 820¢. VOID: stake back to both.
  assert.deepEqual(r.settled.map((s) => [s.title, s.result, s.picksSettled]).sort(),
    [["NO market", "no", 2], ["VOID market", "scalar", 2], ["YES market", "yes", 2]]);
  assert.equal(await balance(1), before1 + 1250 + 0 + 500);
  assert.equal(await balance(2), before2 + 0 + 820 + 500);
  assert.equal(await pickStatus("YES", 1), "won");   assert.equal(await pickStatus("YES", 2), "lost");
  assert.equal(await pickStatus("NO", 1), "lost");   assert.equal(await pickStatus("NO", 2), "won");
  assert.equal(await pickStatus("VOID", 1), "void"); assert.equal(await pickStatus("VOID", 2), "void");

  // Not paid: a finalized word we don't know, a finalized empty result, a result still open to dispute, a market Kalshi
  // didn't return. All picks stay open; none of them is a payout.
  for (const n of ["UNKNOWN", "EMPTY", "DETERMINED", "MISSING"] as const) {
    assert.equal(await pickStatus(n, 1), "open", `${n} stays open`);
    assert.equal((await db!.query(`select result from markets where id = ${mid(n)}`)).rows[0].result, null, `${n} gets no result`);
  }
  assert.equal(await ledger("pick_payout"), 2);
  assert.equal(await ledger("pick_refund"), 2);
  assert.deepEqual(r.stuck.map((x) => [x.title, x.kind]).sort(),
    [["EMPTY market", "unrecognised_result"], ["MISSING market", "not_at_source"], ["UNKNOWN market", "unrecognised_result"]]);
  assert.equal(r.waiting, 1, "the determined result is waiting, not stuck");
  assert.equal(r.checked, 7, "tomorrow's game isn't checked");
  assert.ok(!asked().includes(T.LATER), "a market whose game hasn't tipped off is not asked about");

  // One alert, detailed enough to act on without opening logs.
  assert.equal(alerts.length, 1);
  assert.equal(r.alerted, 3);
  for (const needle of ["UNKNOWN market", T.UNKNOWN, '"voided"', "EMPTY market", `""`, "MISSING market", `Kalshi returned no data for ${T.MISSING}`, "2 open picks", "$10.00 staked"]) {
    assert.ok(alerts[0]!.includes(needle), `alert mentions ${needle}\n${alerts[0]}`);
  }
});

test("running it again pays nothing twice and stays quiet about markets it already alerted", { skip }, async () => {
  const payouts = await ledger("pick_payout"), refunds = await ledger("pick_refund");
  const [b1, b2] = [await balance(1), await balance(2)];
  alerts.length = 0;
  const r = await run();
  assert.equal(r.picksSettled, 0);
  assert.deepEqual(r.settled, []);
  assert.equal(await ledger("pick_payout"), payouts);
  assert.equal(await ledger("pick_refund"), refunds);
  assert.deepEqual([await balance(1), await balance(2)], [b1, b2]);
  assert.deepEqual(alerts, [], "alerted a minute ago; the repeat time hasn't passed");
  assert.equal(r.stuck.length, 3, "but it still checks them every run");
});

test("a stuck market alerts again after the repeat time, and once per repeat, not once per run", { skip }, async () => {
  await db!.query(`update settlement_alerts set last_alerted_at = now() - interval '61 minutes'`);
  alerts.length = 0;
  await run();
  assert.equal(alerts.length, 1);
  alerts.length = 0;
  await run();
  assert.equal(alerts.length, 0);
  // The repeat time is a setting, not a number in code (ADR-018).
  await db!.query(`update app_config set value = '5' where key = 'settlement_alert_repeat_minutes'`);
  await db!.query(`update settlement_alerts set last_alerted_at = now() - interval '6 minutes'`);
  await run();
  assert.equal(alerts.length, 1);
  await db!.query(`update app_config set value = '60' where key = 'settlement_alert_repeat_minutes'`);
});

test("a determined result that never finalizes is called stuck after the configured time, and its picks stay open", { skip }, async () => {
  alerts.length = 0;
  await db!.query(`update games set tip_off_at = now() - interval '9 hours' where id = '${GAME_NOW}'`);
  const r = await run();
  const stuck = r.stuck.find((x) => x.title === "DETERMINED market");
  assert.equal(stuck?.kind, "not_finalized");
  assert.match(stuck!.detail, /status "determined" 9h \d+m after tip-off \(limit 480 min\)/);
  assert.equal(alerts.length, 1, "new problem, so it alerts at once");
  assert.equal(await pickStatus("DETERMINED", 1), "open");
  await db!.query(`update games set tip_off_at = now() - interval '3 hours' where id = '${GAME_NOW}'`);
});

test("when Kalshi finalizes the stuck markets, two runs at once pay each pick exactly once and the alert records clear", { skip }, async () => {
  useKalshi({ edit: {
    [T.DETERMINED]: { status: "finalized", result: "yes" },
    [T.UNKNOWN]: { result: "no" },
  } });
  const payouts = await ledger("pick_payout"), refunds = await ledger("pick_refund");
  const [b1, b2] = [await balance(1), await balance(2)];
  const [a, b] = await Promise.all([run(), run()]);

  assert.equal(a.picksSettled + b.picksSettled, 4, "four picks settled between the two runs: two markets, two users each");
  assert.equal(await ledger("pick_payout"), payouts + 2, "DETERMINED: user 1 wins; UNKNOWN: user 2 wins");
  assert.equal(await ledger("pick_refund"), refunds);
  assert.equal(await balance(1) - b1, 1250);
  assert.equal(await balance(2) - b2, 820);
  assert.equal((await db!.query(`select count(*)::int n from picks where status = 'open' and market_id in (${mid("DETERMINED")}, ${mid("UNKNOWN")})`)).rows[0].n, 0);
  const { rows } = await db!.query(`select m.title from settlement_alerts a join markets m on m.id = a.market_id order by 1`);
  assert.deepEqual(rows.map((r) => r.title), ["EMPTY market", "MISSING market"], "settled markets leave the table; the others stay");
});

test("results Kalshi already showed are paid even when Kalshi is down; a crash between the result and the payout is finished next run", { skip }, async () => {
  // The result was written but the payout never ran (worker died between the two).
  await db!.query(`update markets set result = 'no', status = 'settled' where id = ${mid("EMPTY")}`);
  const down: MarketSource<KalshiMarket> = { name: "kalshi", listOpen: async () => [], getByIds: async () => { throw new Error("Kalshi is down"); } };
  alerts.length = 0;
  await assert.rejects(runSettlement(db!, { alert, source: down }), /Kalshi is down/);
  assert.equal(await pickStatus("EMPTY", 2), "won", "settled before Kalshi was asked");
  assert.equal(await pickStatus("EMPTY", 1), "lost");
  const { rows: [run1] } = await db!.query(`select status, error from pipeline_runs where job = 'settle' order by id desc limit 1`);
  assert.equal(run1.status, "failed", "the outage still fails the run, so the scheduler alerts");
});

test("a pick that commits while the result is being written is settled, not left open on a resolved market", { skip }, async () => {
  // User 3's pick has passed every check but not committed. The job must wait for it (ADR-020), then pay it too.
  await db!.query(`insert into auth.users (id) values ('${USER(3)}')`);
  await asUser(3, `select create_profile('Settler3')`);
  await db!.query(`update markets set prices_updated_at = now() where id = ${mid("LATER")}`);
  const c = await db!.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [USER(3)]);
    await c.query(`select place_pick('${card(NAMES.indexOf("LATER"))}', 'yes')`);
    await db!.query(`update games set tip_off_at = now() - interval '3 hours' where id = '${GAME_LATER}'`);
    useKalshi();
    const job = settleJob(alert, feed).run(db!) as Promise<SettleSummary>;
    // Wait until the job is blocked on the market row the pick holds.
    let blocked = false;
    for (let i = 0; i < 150 && !blocked; i++) {
      const { rows } = await db!.query(`select count(*)::int n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database() and query ilike '%for no key update%'`);
      blocked = rows[0].n > 0;
      if (!blocked) await new Promise((r) => setTimeout(r, 20));
    }
    assert.ok(blocked, "the job waits for the in-flight pick");
    await c.query("commit");
    const r = await job;
    assert.equal(r.picksSettled, 3, "users 1, 2 and the in-flight pick of user 3");
    assert.equal(posts.length, 1, "what settled goes to the test feed");
    assert.match(posts[0]!, /Settled · 3 picks in 1 market[\s\S]*LATER market: Yes · 3 picks/);
  } finally { c.release(); }
  assert.equal((await db!.query(`select count(*)::int n from picks where status = 'open' and market_id = ${mid("LATER")}`)).rows[0].n, 0);
  assert.equal(await pickStatus("LATER", 3), "won");
});

test("a run with nothing left to settle posts nothing, and runs under the scheduler's lock and logging", { skip }, async () => {
  posts.length = 0;
  const outcome = await runJob(db!, settleJob(alert, feed), alert);
  assert.equal(outcome.status, "ok");
  assert.equal((outcome as { outputs: SettleSummary }).outputs.picksSettled, 0);
  assert.deepEqual(posts, []);
});

// ---------------------------------------------------------------- QA attacks (each sets up its own markets)

let extra = 0;
/** A fresh picked market on its own game: user 1 picks yes, user 2 picks no, then the game tips off. */
async function pickedMarket(title: string, opts: { ticker?: string | null; slateOffset?: number; tippedHoursAgo?: number } = {}): Promise<string> {
  const k = ++extra;
  const hex = k.toString(16).padStart(4, "0"), L = String.fromCharCode(64 + k);
  const game = `a6100000-0000-0000-0000-00000000${hex}`, player = `a6200000-0000-0000-0000-00000000${hex}`;
  const market = `a6300000-0000-0000-0000-00000000${hex}`, cardId = `a6400000-0000-0000-0000-00000000${hex}`;
  await db!.query(`
    insert into teams (id, league, name, abbr) values (${100 + 2 * k},'nba','H${k}','Q${L}H'), (${101 + 2 * k},'nba','A${k}','Q${L}A');
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at) values ('${game}','nba',storyline_today(),${100 + 2 * k},${101 + 2 * k}, now() + interval '6 hours');
    insert into players (id, league, full_name, team_id) values ('${player}','nba','QA ${title}',${100 + 2 * k});
    insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
      values ('${market}','nba','${game}','player_stat','${title}','${player}','points',${k},40,61,'open',now());
    insert into cards (id, slate_date, sort_key, game_id, subject, player_id, market_id, blurb)
      values ('${cardId}', storyline_today(), ${100 + k}, '${game}', 'player', '${player}', '${market}', 'b');`);
  if (opts.ticker !== null) {
    await db!.query(`insert into external_ids (source, kind, league, external_id, market_id) values ('kalshi','market','nba',$1,'${market}')`, [opts.ticker ?? `QA-${title}`]);
  }
  for (const i of [1, 2]) await asUser(i, `select place_pick('${cardId}', '${i === 1 ? "yes" : "no"}')`);
  await db!.query(`update games set tip_off_at = now() - make_interval(hours => $2::int), slate_date = storyline_today() + $3::int where id = $1`,
    [game, opts.tippedHoursAgo ?? 3, opts.slateOffset ?? 0]);
  await db!.query(`update cards set slate_date = storyline_today() + $2::int where id = $1`, [cardId, opts.slateOffset ?? 0]);
  return market;
}
/** A Kalshi stand-in that answers each ticker from a table (several rows per ticker allowed, to model duplicates). */
const sourceOf = (answers: Record<string, Partial<KalshiMarket>[]>): MarketSource<KalshiMarket> => ({
  name: "kalshi", listOpen: async () => [],
  getByIds: async (ids) => ids.flatMap((t) => (answers[t] ?? []).map((m) => ({ ticker: t, status: "closed", result: "", ...m }) as KalshiMarket)),
});
const openPicks = async (market: string) => Number((await db!.query(`select count(*) n from picks where market_id = $1 and status = 'open'`, [market])).rows[0].n);

// Attacks: alert flapping. A market Kalshi drops from one response and returns (still unfinalized) in the next must not
// re-alert every other run; Michael chose an hourly repeat.
test("a market that flaps between missing at Kalshi and pending does not re-alert faster than the repeat time", { skip }, async () => {
  const m = await pickedMarket("FLAP market");
  const missing = sourceOf({}), back = sourceOf({ "QA-FLAP market": [{ status: "active", result: "" }] });
  alerts.length = 0;
  await runSettlement(db!, { alert, source: missing });
  await runSettlement(db!, { alert, source: back });
  await runSettlement(db!, { alert, source: missing });
  assert.equal(await openPicks(m), 2);
  assert.equal(alerts.filter((a) => a.includes("FLAP market")).length, 1,
    `three runs ten minutes apart in production; expected one alert within the ${60}-minute repeat, got:\n${alerts.join("\n---\n")}`);
});

// Attacks: duplicate / contradictory source data. Two finalized rows for one ticker with different results must not be paid
// on whichever came last ("paying on a guess is the one mistake that can't be taken back").
test("contradictory finalized results for one ticker pay nothing and alert", { skip }, async () => {
  const m = await pickedMarket("DUP market");
  const [b1, b2] = [await balance(1), await balance(2)];
  alerts.length = 0;
  const r = await runSettlement(db!, { alert, source: sourceOf({ "QA-DUP market": [{ status: "finalized", result: "yes" }, { status: "finalized", result: "no" }] }) });
  assert.deepEqual([await balance(1), await balance(2)], [b1, b2], "nobody is paid on contradictory data");
  assert.equal(await openPicks(m), 2);
  assert.equal((await db!.query(`select result from markets where id = $1`, [m])).rows[0].result, null);
  assert.ok(r.stuck.some((s) => s.title === "DUP market"), "the contradiction is reported as stuck");
});

// Attacks: the no-ticker branch (untested). A picked market with no Kalshi id can never be resulted: it must alert, not
// silently wait, and must not be asked about or paid.
test("a picked market with no Kalshi ticker on file is stuck and alerted, never paid", { skip }, async () => {
  const m = await pickedMarket("NOTICKER market", { ticker: null });
  alerts.length = 0;
  const asks: string[][] = [];
  const r = await runSettlement(db!, { alert, source: { name: "kalshi", listOpen: async () => [], getByIds: async (ids) => { asks.push(ids); return []; } } });
  const s = r.stuck.find((x) => x.title === "NOTICKER market");
  assert.equal(s?.kind, "not_at_source");
  assert.equal(s?.ticker, null);
  assert.ok(alerts.some((a) => a.includes("NOTICKER market") && a.includes("no Kalshi ticker")), alerts.join("\n"));
  assert.equal(await openPicks(m), 2);
  assert.ok(!asks.flat().includes("null"));
});

// Attacks: the storyline_day() rollover. A game on yesterday's slate that Kalshi finalizes after the rollover must still settle
// (a slate-day filter on candidates would leave its picks open with no alert at all).
test("a market from yesterday's slate that finalizes after the rollover still settles", { skip }, async () => {
  const m = await pickedMarket("ROLLOVER market", { slateOffset: -1, tippedHoursAgo: 20 });
  const b1 = await balance(1);
  const r = await runSettlement(db!, { alert, source: sourceOf({ "QA-ROLLOVER market": [{ status: "finalized", result: "yes" }] }) });
  assert.ok(r.settled.some((s) => s.title === "ROLLOVER market" && s.picksSettled === 2));
  assert.equal(await openPicks(m), 0);
  assert.equal(await balance(1) - b1, 1250);
});

// Attacks: the "one market's DB error doesn't block the others, and leaves no result without its payouts" claim (untested).
test("a database error settling one market rolls back its result, settles the others, and fails the run", { skip }, async () => {
  const bad = await pickedMarket("BROKEN market"), good = await pickedMarket("FINE market");
  await db!.query(`
    create function qa_break_settle() returns trigger language plpgsql as $$
    begin if new.market_id = '${bad}' and new.status <> 'open' then raise exception 'qa: injected failure'; end if; return new; end $$;
    create trigger qa_break_settle before update on picks for each row execute function qa_break_settle();`);
  try {
    const src = sourceOf({ "QA-BROKEN market": [{ status: "finalized", result: "yes" }], "QA-FINE market": [{ status: "finalized", result: "no" }] });
    await assert.rejects(runSettlement(db!, { alert, source: src }), /could not settle 1 market\(s\); the others were settled: BROKEN market .*qa: injected failure/);
    assert.equal(await openPicks(good), 0, "the healthy market settled");
    assert.equal(await openPicks(bad), 2);
    const { rows: [b] } = await db!.query(`select result, status from markets where id = $1`, [bad]);
    assert.equal(b.result, null, "no result is left behind without its payouts");
  } finally {
    await db!.query(`drop trigger qa_break_settle on picks; drop function qa_break_settle();`);
  }
  // Next run, with the fault gone, finishes it.
  await runSettlement(db!, { alert, source: sourceOf({ "QA-BROKEN market": [{ status: "finalized", result: "yes" }] }) });
  assert.equal(await openPicks(bad), 0);
});
