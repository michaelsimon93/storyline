// The ingest watch (STO-154): one alert when ingest has failed for the configured time, from pipeline_runs on a real Postgres.
// Acceptance: "With ingest failing for longer than the configured time, one alert says so (not one per run)."

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "../src/lib/db.js";
import { runIngestWatch } from "../src/jobs/ingestWatch.js";
import { freshDb } from "./helpers/testDb.js";

const skip = !process.env.TEST_DATABASE_URL && "set TEST_DATABASE_URL to run integration tests";
let db: Db | null = null;
let alerts: string[] = [];
const alert = async (m: string) => { alerts.push(m); };
const watch = () => runIngestWatch(db!, { alert, date: "2026-12-06" });

before(async () => { db = await freshDb("storyline_ingest_watch_test"); });
after(async () => { await db?.end(); });
beforeEach(async () => {
  alerts = [];
  await db?.query(`delete from pipeline_runs; update app_config set value = '180' where key = 'ingest_fail_alert_minutes'`);
});

/** An ingest run that started `minAgo` minutes ago. */
const ingestRun = (status: "ok" | "failed", minAgo: number) => db!.query(
  `insert into pipeline_runs (job, slate_date, status, started_at, finished_at, error)
   values ('ingest', '2026-12-06', $1, now() - make_interval(mins => $2), now() - make_interval(mins => $2), $3)`,
  [status, minAgo, status === "failed" ? "Error: ESPN HTTP 403\n    at getGames" : null]);

test("ingest failing for longer than the threshold: one alert, naming the count, the span and the cause", { skip }, async () => {
  await ingestRun("ok", 600);
  for (const m of [300, 180, 60]) await ingestRun("failed", m);   // 3 failures spanning 240 min
  const r = await watch();
  assert.deepEqual([r.state, r.state === "failing" && r.alerted], ["failing", true]);
  assert.equal(alerts.length, 1);
  assert.match(alerts[0]!, /ingest has failed 3 times in a row over 240 min, with no ok run since/);
  assert.match(alerts[0]!, /Error: ESPN HTTP 403/);
});

test("safe to re-run: the same outage alerts once, however many times the watch runs or ingest fails again", { skip }, async () => {
  for (const m of [300, 60]) await ingestRun("failed", m);
  await watch(); await watch();
  await ingestRun("failed", 5);
  const again = await watch();
  assert.equal(alerts.length, 1);
  assert.ok(again.state === "failing" && !again.alerted && again.failures === 3);
});

test("a new outage after an ok run alerts again", { skip }, async () => {
  for (const m of [900, 600]) await ingestRun("failed", m);
  await watch();
  await ingestRun("ok", 500);
  assert.equal((await watch()).state, "healthy");
  for (const m of [400, 100]) await ingestRun("failed", m);
  await watch();
  assert.equal(alerts.length, 2);
});

test("failing for less than the threshold, or a single failure: no alert", { skip }, async () => {
  await ingestRun("failed", 100);
  assert.equal((await watch()).state, "failing");
  await ingestRun("failed", 10);                                   // 90 min < 180
  await watch();
  assert.deepEqual(alerts, []);
});

test("ingest ok again, or never run: healthy, no alert; the threshold comes from app_config", { skip }, async () => {
  assert.equal((await watch()).state, "healthy");
  for (const m of [300, 200]) await ingestRun("failed", m);
  await ingestRun("ok", 10);
  assert.equal((await watch()).state, "healthy");
  await ingestRun("failed", 5);
  await ingestRun("failed", 3);
  assert.deepEqual(alerts, []);
  await db!.query(`update app_config set value = '1' where key = 'ingest_fail_alert_minutes'`);
  await watch();
  assert.equal(alerts.length, 1, "2 failures 2 min apart pass a 1-minute threshold");
});

test("the watch logs its own run, and a run whose alert fails is not marked alerted", { skip }, async () => {
  for (const m of [300, 60]) await ingestRun("failed", m);
  await assert.rejects(runIngestWatch(db!, { alert: async () => { throw new Error("webhook down"); } }), /webhook down/);
  await watch();
  assert.equal(alerts.length, 1, "the next run still alerts");
  const rows = (await db!.query(`select status from pipeline_runs where job = 'ingest:watch' order by id`)).rows.map((r) => r.status);
  assert.deepEqual(rows, ["failed", "ok"]);
});

test("a bad threshold row fails the watch's own run, on the record", { skip }, async () => {
  await db!.query(`alter table app_config disable trigger all; update app_config set value = '"x"' where key = 'ingest_fail_alert_minutes'; alter table app_config enable trigger all`);
  await assert.rejects(watch(), /ingest_fail_alert_minutes should be int/);
  const rows = (await db!.query(`select status from pipeline_runs where job = 'ingest:watch'`)).rows;
  assert.deepEqual(rows.map((r) => r.status), ["failed"]);
});
