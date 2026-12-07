// The ingest watch (STO-154): one alert when ingest has been failing for a while, instead of one red alert per failed run.
//
// Reads pipeline_runs only. An "outage" is the failed ingest runs since the last ok one, and counts only while the newest finished
// run is a failure (one ok run ends it). It alerts when the outage spans the configured time, measured from its first failure to
// its latest, so a single failure just before the overnight gap never alerts. Each watch run records which outage it alerted
// about, so later runs of the same outage stay quiet; a new outage (after an ok run) can alert again.

import { withRun, type Db } from "../lib/db.js";
import { loadIngestWatchConfig } from "../lib/config.js";
import { alertText } from "../lib/alertText.js";
import type { Alert } from "../lib/alert.js";
import { resolveSlateDate } from "./ingest.js";

export const JOB = "ingest:watch";
const WATCHED = "ingest";

export type IngestWatchResult =
  | { state: "healthy" }
  | { state: "failing"; failures: number; spanMinutes: number; alerted: boolean; outageSinceRunId: number };

export async function runIngestWatch(db: Db, opts: { alert: Alert; date?: string }): Promise<IngestWatchResult> {
  const slateDate = await resolveSlateDate(db, opts.date);
  return withRun(db, JOB, slateDate, async () => {
    const { ingestFailAlertMinutes: threshold } = await loadIngestWatchConfig(db);   // inside the run, so a bad row leaves a failed pipeline_runs row
    const { rows: [o] } = await db.query<{
      latest_status: string | null; first_id: string | null; failures: string; span_min: string | null;
      first_at: Date | null; last_ok_at: Date | null; last_error: string | null;
    }>(
      `with finished as (select id, status, started_at, error from pipeline_runs where job = $1 and status in ('ok', 'failed')),
            last_ok as (select max(id) as id from finished where status = 'ok'),
            bad as (select * from finished where status = 'failed' and id > coalesce((select id from last_ok), 0))
       select (select status from finished order by id desc limit 1) as latest_status,
              (select min(id) from bad) as first_id, (select count(*) from bad) as failures,
              (select extract(epoch from max(started_at) - min(started_at)) / 60 from bad) as span_min,
              (select min(started_at) from bad) as first_at,
              (select started_at from finished where id = (select id from last_ok)) as last_ok_at,
              (select error from bad order by id desc limit 1) as last_error`, [WATCHED]);
    if (o!.latest_status !== "failed") return { state: "healthy" } as IngestWatchResult;

    const outageSinceRunId = Number(o!.first_id);
    const failures = Number(o!.failures);
    const spanMinutes = Math.round(Number(o!.span_min));
    if (spanMinutes < threshold) return { state: "failing", failures, spanMinutes, alerted: false, outageSinceRunId };

    const { rows: [prior] } = await db.query<{ n: string }>(
      `select count(*) as n from pipeline_runs where job = $1 and status = 'ok' and outputs->>'alerted' = 'true' and outputs->>'outageSinceRunId' = $2`,
      [JOB, String(outageSinceRunId)]);
    if (Number(prior!.n) > 0) return { state: "failing", failures, spanMinutes, alerted: false, outageSinceRunId };

    const since = o!.last_ok_at ? `last ok run: ${o!.last_ok_at.toISOString()}` : "no ok ingest run on record";
    await opts.alert(alertText({
      severity: "failed", job: WATCHED,
      headline: `ingest has failed ${failures} times in a row over ${spanMinutes} min, with no ok run since`,
      note: `${since}; first failed run is pipeline_runs id ${outageSinceRunId}. One alert per outage: the per-run failure alerts keep coming, this one will not repeat. ` +
        `Latest error: ${(o!.last_error ?? "").split("\n")[0]!.slice(0, 200)}`,
    }));
    return { state: "failing", failures, spanMinutes, alerted: true, outageSinceRunId };
  });
}
