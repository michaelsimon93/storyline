// The Discord pick feed end to end (STO-57): real Postgres, real place_pick, a fake Discord sender.
// Proves each pick posts exactly once across re-runs, a failed post is retried and never touches the pick,
// the flag and the age limit stop posting, and a burst is split into capped messages.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { runPickFeed, type PostPicks } from "../src/jobs/pickFeed.js";
import type { Db } from "../src/lib/db.js";
import { freshDb } from "./helpers/testDb.js";

const skip = !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL to run integration tests";
const GAME = "a8000000-0000-0000-0000-0000000000e1";
const USER = (i: number) => `a8000000-0000-0000-0000-00000000000${i}`;
const card = (i: number) => `a8000000-0000-0000-0000-0000000000c${i}`;
const market = (i: number) => `a8000000-0000-0000-0000-0000000000d${i}`;
const CARDS = 6;

let db: Db | null = null;

/** A fake Discord: records what it was sent and answers `ok`. */
function discord(ok = true): PostPicks & { sent: string[] } {
  const sent: string[] = [];
  return Object.assign(async (c: string) => { sent.push(c); return ok; }, { sent });
}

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
const pick = (user: number, c: number, side: "yes" | "no") => asUser(user, `select place_pick('${card(c)}', '${side}')`);
const posted = async () => Number((await db!.query(`select count(*) n from pick_feed_posts`)).rows[0].n);
const runs = async () => Number((await db!.query(`select count(*) n from pipeline_runs where job = 'pick_feed'`)).rows[0].n);
const money = async () => (await db!.query(`select (select count(*) from ledger_entries) l, (select string_agg(status::text, ',' order by id) from picks) s`)).rows[0];

before(async () => {
  db = await freshDb("storyline_pick_feed_test");
  if (!db) return;
  await db.query(`
    insert into teams (id, league, name, abbr) values (1,'nba','A','AAA'), (2,'nba','B','BBB');
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at) values
      ('${GAME}','nba',storyline_today(),1,2, now() + interval '6 hours');`);
  for (let i = 0; i < CARDS; i++) {
    const player = `a8000000-0000-0000-0000-0000000000b${i}`;
    await db.query(`
      insert into players (id, league, full_name, team_id) values ('${player}','nba','Player ${i}',1);
      insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at)
        values ('${market(i)}','nba','${GAME}','player_stat','Player ${i}: ${20 + i}+ points','${player}','points',${20 + i},40,61,'open',now());
      insert into cards (id, slate_date, sort_key, game_id, subject, player_id, market_id, blurb)
        values ('${card(i)}', storyline_today(), ${i}, '${GAME}', 'player', '${player}', '${market(i)}', 'b');`);
  }
  for (const [i, name] of [[1, "Fan2"], [2, "Hooper_23"]] as const) {
    await db.query(`insert into auth.users (id) values ('${USER(i)}')`);
    await asUser(i, `select create_profile('${name}')`);
  }
});
after(async () => { await db?.end(); });

test("with nothing new, a run posts nothing and writes no pipeline_runs row", { skip }, async () => {
  const d = discord();
  assert.deepEqual(await runPickFeed(db!, d), { status: "idle" });
  assert.deepEqual(d.sent, []);
  assert.equal(await runs(), 0);
});

test("each pick posts once with name, side, price, market, stake and balance after; a re-run posts nothing", { skip }, async () => {
  await pick(1, 0, "yes");
  await pick(1, 1, "no");
  const d = discord();
  assert.deepEqual(await runPickFeed(db!, d), { status: "ok", posted: 2 });
  assert.equal(d.sent.length, 1, "one message for the batch");
  const [first, second] = d.sent[0]!.split("\n");
  // $100 signup, $5 stake each (stake_cents from app_config): balance after is $95, then $90.
  assert.equal(first, "**Fan2** picked **Yes** at 40% · Player 0: 20+ points · $5.00 → balance $95.00");
  assert.equal(second, "**Fan2** picked **No** at 61% · Player 1: 21+ points · $5.00 → balance $90.00");
  assert.ok(!d.sent[0]!.includes(USER(1)), "never the anonymous user id");
  assert.equal(await runs(), 1);

  const again = discord();
  assert.deepEqual(await runPickFeed(db!, again), { status: "idle" });
  assert.deepEqual(again.sent, []);
  assert.equal(await posted(), 2);
});

test("a failed post records nothing and changes no pick or ledger row; the next run posts it", { skip }, async () => {
  await pick(2, 0, "no");
  const before = await money();
  const down = discord(false);
  const alerts: string[] = [];
  const alert = async (m: string) => { alerts.push(m); };
  assert.deepEqual(await runPickFeed(db!, down, alert), { status: "post_failed", waiting: 1 });
  assert.deepEqual(await runPickFeed(db!, down, alert), { status: "post_failed", waiting: 1 });
  assert.equal(down.sent.length, 2);
  assert.equal(alerts.length, 1, "one alert per streak of failures, not one a minute");
  assert.match(alerts[0]!, /Discord refused the picks post/);
  assert.equal(await posted(), 2, "the failed pick is not marked posted");
  assert.deepEqual(await money(), before, "the feed never touches picks or the ledger");

  const up = discord();
  assert.deepEqual(await runPickFeed(db!, up), { status: "ok", posted: 1 });
  assert.match(up.sent[0]!, /^\*\*Hooper\\_23\*\* picked \*\*No\*\*/, "an underscore in a name is escaped, not italics");
});

test("the flag off posts nothing and leaves the pick waiting; the webhook unset does too", { skip }, async () => {
  await pick(2, 1, "yes");
  await db!.query(`update feature_flags set enabled = false where key = 'discord_pick_feed'`);
  const d = discord();
  assert.equal((await runPickFeed(db!, d)).status, "off");
  assert.equal((await runPickFeed(db!, null)).status, "off");
  assert.deepEqual(d.sent, []);
  await db!.query(`update feature_flags set enabled = true where key = 'discord_pick_feed'`);
  assert.deepEqual(await runPickFeed(db!, d), { status: "ok", posted: 1 });
});

test("a burst is split into messages of pick_feed_max_per_post, oldest first", { skip }, async () => {
  await db!.query(`update app_config set value = '2' where key = 'pick_feed_max_per_post'`);
  for (const c of [2, 3, 4]) await pick(1, c, "yes");
  const d = discord();
  assert.deepEqual(await runPickFeed(db!, d), { status: "ok", posted: 2 });
  assert.deepEqual(await runPickFeed(db!, d), { status: "ok", posted: 1 });
  assert.deepEqual(d.sent.map((m) => m.split("\n").map((l) => l.match(/Player (\d)/)![1])), [["2", "3"], ["4"]]);
  await db!.query(`update app_config set value = '10' where key = 'pick_feed_max_per_post'`);
});

test("picks older than pick_feed_max_age_minutes are never posted (no backfill)", { skip }, async () => {
  await pick(1, 5, "no");
  await db!.query(`update picks set created_at = created_at - interval '61 minutes' where card_id = $1`, [card(5)]);
  const d = discord();
  assert.deepEqual(await runPickFeed(db!, d), { status: "idle" });
  assert.deepEqual(d.sent, []);
});

// Attacks "balance after": a worker transaction (settlement paying an earlier pick) that starts before the pick but
// commits after it gets a created_at earlier than the pick, so a created_at cut-off counts money the user didn't have yet.
test("balance after ignores a payout committed after the pick by a transaction that started before it", { skip }, async () => {
  const settle = await db!.connect();
  try {
    await settle.query("begin");
    await settle.query("select now()");                                    // the settlement transaction's clock starts here
    await pick(2, 2, "yes");                                               // Hooper_23: $100 - 3 x $5 = $85.00 right after this pick
    await settle.query(`insert into ledger_entries (user_id, wallet_id, type, amount_cents, pick_id)
      select user_id, wallet_id, 'pick_payout', 1000, id from picks where user_id = $1 and card_id = $2`, [USER(2), card(0)]);
    await settle.query("commit");
  } catch (e) { await settle.query("rollback").catch(() => {}); throw e; } finally { settle.release(); }
  const d = discord();
  assert.deepEqual(await runPickFeed(db!, d), { status: "ok", posted: 1 });
  assert.match(d.sent[0]!, /Player 2: 22\+ points · \$5\.00 → balance \$85\.00$/);
});

test("app users can't read or write the feed's table", { skip }, async () => {
  await assert.rejects(asUser(1, `select * from pick_feed_posts`), /permission denied/);
  await assert.rejects(asUser(1, `insert into pick_feed_posts (pick_id) select id from picks limit 1`), /permission denied/);
});
