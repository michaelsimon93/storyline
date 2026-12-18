// Proves place_pick's wallet lock: two picks racing for the last $5 can't both win.
// Uses two real Postgres connections, each acting as the same signed-in user.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import type { Db } from "../src/lib/db.js";
import { freshDb } from "./helpers/testDb.js";

const USER = "33333333-3333-3333-3333-333333333333";
const CARD_A = "00000000-0000-0000-0000-00000000aaa1";
const CARD_B = "00000000-0000-0000-0000-00000000aaa2";
const skip = !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL to run integration tests";

let db: Db | null = null;

before(async () => {
  db = await freshDb("storyline_concurrency_test");
  if (!db) return;
  await db.query(`
    insert into teams (id, league, name, abbr) values (1,'nba','Spurs','SAS'), (2,'nba','Warriors','GSW');
    insert into players (id, league, full_name, team_id) values
      ('00000000-0000-0000-0000-0000000000b1','nba','Player One',1),
      ('00000000-0000-0000-0000-0000000000b2','nba','Player Two',2);
    insert into games (id, league, slate_date, home_team_id, away_team_id, tip_off_at)
      values ('00000000-0000-0000-0000-0000000000e1','nba',storyline_today(),1,2, now() + interval '6 hours');
    insert into markets (id, league, game_id, kind, title, player_id, stat, strike, yes_ask_cents, no_ask_cents, status, prices_updated_at) values
      (md5('M1')::uuid,'nba','00000000-0000-0000-0000-0000000000e1','player_stat','Player One: 20+ points','00000000-0000-0000-0000-0000000000b1','points',20,50,51,'open',now()),
      (md5('M2')::uuid,'nba','00000000-0000-0000-0000-0000000000e1','player_stat','Player Two: 20+ points','00000000-0000-0000-0000-0000000000b2','points',20,50,51,'open',now());
    insert into cards (id, slate_date, sort_key, game_id, subject, player_id, team_id, market_id, blurb) values
      ('${CARD_A}', storyline_today(), 1, '00000000-0000-0000-0000-0000000000e1', 'player', '00000000-0000-0000-0000-0000000000b1', 1, md5('M1')::uuid, 'a'),
      ('${CARD_B}', storyline_today(), 2, '00000000-0000-0000-0000-0000000000e1', 'player', '00000000-0000-0000-0000-0000000000b2', 2, md5('M2')::uuid, 'b');
    insert into auth.users (id) values ('${USER}');`);

  // Sign up through the real function, then drain the wallet to exactly $5.
  await asUser(async (c) => { await c.query(`select create_profile('Racer')`); });
  await db.query(`insert into ledger_entries (user_id, wallet_id, type, amount_cents, memo)
                  select user_id, id, 'adjustment', -9500, 'test: leave exactly $5' from wallets`);
});

after(async () => { await db?.end(); });

/**
 * Run fn inside a transaction on its own connection, acting as the signed-in USER.
 * If `holdUntil` is given, the transaction stays open (holding its locks) until it resolves.
 */
async function asUser<T>(fn: (c: pg.PoolClient) => Promise<T>, holdUntil?: Promise<void>, uid = USER): Promise<T> {
  const c = await db!.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    const out = await fn(c);
    if (holdUntil) await holdUntil;
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Resolves once some backend is blocked waiting on a lock, or after timeoutMs. Returns whether it saw one. */
async function waitForLockWait(timeoutMs = 3_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { rows } = await db!.query(
      `select count(*)::int n from pg_stat_activity where wait_event_type = 'Lock' and datname = current_database()`);
    if (rows[0].n > 0) return true;
    await new Promise((r) => setTimeout(r, 20));
  }
  return false;
}

function gate() {
  let open!: () => void;
  const p = new Promise<void>((r) => (open = r));
  return { p, open };
}

test("two simultaneous picks on a $5 wallet: exactly one succeeds", { skip }, async () => {
  // A places its pick and keeps its transaction open. B fires while A holds the lock.
  // We release A only after Postgres shows B blocked on the lock: deterministic, no sleeps.
  const releaseA = gate();
  let aPicked!: () => void;
  const aDone = new Promise<void>((r) => (aPicked = r));
  const a = asUser(async (c) => { const r = await c.query(`select place_pick('${CARD_A}', 'yes')`); aPicked(); return r; }, releaseA.p);
  await aDone;
  const b = asUser((c) => c.query(`select place_pick('${CARD_B}', 'yes')`));
  // Observe both outcomes immediately, so an early rejection is never "unhandled".
  const settled = Promise.allSettled([a, b]);

  const bBlocked = await waitForLockWait();
  releaseA.open();
  const [ra, rb] = await settled;

  assert.ok(bBlocked, "B should have waited on A's wallet lock (if not, the lock is missing)");
  assert.equal(ra.status, "fulfilled", "first pick should succeed");
  assert.equal(rb.status, "rejected", "second pick must not also succeed");
  assert.match(String((rb as PromiseRejectedResult).reason), /insufficient_funds/);

  const { rows: [r] } = await db!.query(`
    select (select count(*)::int from picks) picks, (select balance_cents from wallet_balances) balance`);
  assert.equal(r.picks, 1);
  assert.equal(r.balance, 0, "balance can never go negative");
});

test("double-tap on the same card: one pick, one stake", { skip }, async () => {
  await db!.query(`insert into ledger_entries (user_id, wallet_id, type, amount_cents, memo)
                   select user_id, id, 'adjustment', 1000, 'test: top up' from wallets`);
  const release = gate();
  const first = asUser((c) => c.query(`select place_pick('${CARD_B}', 'no')`), release.p);
  const second = asUser((c) => c.query(`select place_pick('${CARD_B}', 'no')`));
  // Either tap may win the lock; the loser can fail before we release, so observe both now.
  const settled = Promise.allSettled([first, second]);
  await waitForLockWait();
  release.open();
  const results = await settled;

  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const { rows: [r] } = await db!.query(`
    select (select count(*)::int from picks where card_id = '${CARD_B}') picks,
           (select count(*)::int from ledger_entries l join picks p on p.id = l.pick_id
            where l.type = 'pick_stake' and p.card_id = '${CARD_B}') stakes`);
  assert.equal(r.picks, 1);
  assert.equal(r.stakes, 1, "exactly one stake for this card");
});

test("two simultaneous renames to the same name: the loser gets display_name_taken, not a raw index error", { skip }, async () => {
  const [U1, U2] = ["44444444-4444-4444-4444-444444444441", "44444444-4444-4444-4444-444444444442"];
  await db!.query(`insert into auth.users (id) values ('${U1}'), ('${U2}')`);
  await asUser((c) => c.query(`select create_profile('Rename_One')`), undefined, U1);
  await asUser((c) => c.query(`select create_profile('Rename_Two')`), undefined, U2);

  // A renames and keeps its transaction open (its row is uncommitted). B asks for the same name meanwhile.
  const release = gate();
  let aRenamed!: () => void;
  const aDone = new Promise<void>((r) => (aRenamed = r));
  const a = asUser(async (c) => { await c.query(`update profiles set display_name = 'Contested' where user_id = auth.uid()`); aRenamed(); }, release.p, U1);
  await aDone;
  const b = asUser((c) => c.query(`update profiles set display_name = 'CONTESTED' where user_id = auth.uid()`), undefined, U2);
  const settled = Promise.allSettled([a, b]);
  const bBlocked = await waitForLockWait();
  release.open();
  const [ra, rb] = await settled;

  assert.ok(bBlocked, "B should wait for A (if not, nothing serializes same-name renames)");
  assert.equal(ra.status, "fulfilled");
  assert.equal(rb.status, "rejected", "the second rename must not also succeed");
  assert.match(String((rb as PromiseRejectedResult).reason), /display_name_taken/);
  const { rows } = await db!.query(`select display_name from profiles where user_id in ('${U1}','${U2}') order by user_id`);
  assert.deepEqual(rows.map((r) => r.display_name), ["Contested", "Rename_Two"]);
});

test("two simultaneous daily claims: exactly one spin pays, the other gets already_claimed", { skip }, async () => {
  // The guarantee is the ledger's unique index on (user_id, grant_date): claim_daily inserts and lets the index
  // decide, so the second insert waits on the first's uncommitted row, then fails. Drop ledger_one_daily and this fails.
  const U = "55555555-5555-5555-5555-555555555551";
  await db!.query(`insert into auth.users (id) values ('${U}')`);
  await asUser((c) => c.query(`select create_profile('Claim_Racer')`), undefined, U);
  await db!.query(`update profiles set created_at = now() - interval '2 days' where user_id = '${U}'`); // not the sign-up day

  const release = gate();
  let aClaimed!: () => void;
  const aDone = new Promise<void>((r) => (aClaimed = r));
  const a = asUser(async (c) => { const r = await c.query(`select * from claim_daily()`); aClaimed(); return r; }, release.p, U);
  await aDone;
  const b = asUser((c) => c.query(`select * from claim_daily()`), undefined, U);
  const settled = Promise.allSettled([a, b]);
  const bBlocked = await waitForLockWait();
  release.open();
  const [ra, rb] = await settled;

  assert.ok(bBlocked, "B should wait on A's uncommitted grant row (if not, the unique index is missing)");
  assert.equal(ra.status, "fulfilled");
  assert.equal(rb.status, "rejected", "the second claim must not also pay");
  assert.match(String((rb as PromiseRejectedResult).reason), /already_claimed/);
  const { rows: [r] } = await db!.query(`
    select (select count(*)::int from ledger_entries where user_id = '${U}' and type = 'daily_grant') grants,
           (select count(*)::int from events where user_id = '${U}' and event = 'grant_claimed') logged,
           (select balance_cents from wallet_balances where user_id = '${U}') balance`);
  // The spin picks the amount (STO-247), so the balance is the start plus whatever A was paid, once.
  const paid = (ra as PromiseFulfilledResult<{ rows: { amount_cents: number }[] }>).value.rows[0]!.amount_cents;
  assert.deepEqual(r, { grants: 1, logged: 1, balance: 10000 + paid });
});
