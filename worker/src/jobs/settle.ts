// The settlement job (STO-13). Every few minutes: find markets that have open picks and whose game has tipped off, ask
// Kalshi where each stands, write the result of the ones Kalshi has FINALIZED, and call settle_market to pay.
//
// - Only a finalized market is paid (ADR-004). A result Kalshi shows before that can still be disputed or amended.
// - yes / no pay the winners; scalar voids and refunds. settle_market already does all three, and its ledger inserts
//   are `on conflict do nothing`, so a re-run, or two runs at once, can't pay twice. This job never decides money.
// - Stuck markets (decided Dec 7, option A): a result we don't recognise, a market Kalshi doesn't return, or one still not
//   finalized long after tip-off gets a detailed alert and NOTHING else: no payout, no void, no timeout. Its picks stay open,
//   and every run checks it again. Fixing one is a hand job for now (STO-71). Each is alerted on the first run that sees it,
//   then once per settlement_alert_repeat_minutes, remembered in settlement_alerts so a restart doesn't reset the clock.
// - Result write and settle_market share one transaction per market, market row locked first (ADR-020), so a failure
//   leaves no result without its payouts, and an in-flight pick makes the write wait. A result already stored is
//   settled as it stands and never overwritten here: changing a result is STO-71's job.
// - Markets are handled in id order, one transaction each: a database error on one market is reported at the end, after the
//   others have been settled.

import type { Db } from "../lib/db.js";
import { withRun } from "../lib/db.js";
import { loadSettlementConfig } from "../lib/config.js";
import { alertText } from "../lib/alertText.js";
import type { Alert } from "../lib/alert.js";
import * as kalshi from "../sources/kalshi.js";
import type { MarketSource } from "../sources/types.js";
import { marketOutcome } from "../domain/kalshiParse.js";
import { resolveSlateDate } from "./ingest.js";

export const JOB = "settle";

export type ProblemKind = "unrecognised_result" | "not_at_source" | "not_finalized";

export interface StuckMarket { marketId: string; title: string; ticker: string | null; kind: ProblemKind; detail: string; openPicks: number; stakeCents: number }
export interface SettledMarket { marketId: string; title: string; result: "yes" | "no" | "scalar"; picksSettled: number }

export interface SettleSummary {
  slateDate: string;
  checked: number;               // markets with open picks whose game has tipped off
  settled: SettledMarket[];
  picksSettled: number;
  waiting: number;               // not finalized yet, not late enough to call stuck
  stuck: StuckMarket[];          // every stuck market this run, alerted or not
  alerted: number;               // how many of them this run's alert covered
}

interface Candidate {
  id: string; title: string; result: "yes" | "no" | "scalar" | null; ticker: string | null;
  minutesSinceTip: number; openPicks: number; stakeCents: number;
}

const MAX_LISTED = 5;   // an alert is capped at ~1500 chars; the rest is "and N more"

/** One market's result write and payout, atomically: the picks settled, and the result they were settled on. */
async function settleOne(db: Db, id: string, result: "yes" | "no" | "scalar" | null): Promise<{ picks: number; result: "yes" | "no" | "scalar" }> {
  const c = await db.connect();
  try {
    await c.query("begin");
    await c.query(`select 1 from markets where id = $1 for no key update`, [id]);   // market first, then wallets (ADR-020)
    if (result) {
      await c.query(`update markets set result = $2, status = 'settled', updated_at = now() where id = $1 and result is null`, [id, result]);
    }
    const { rows } = await c.query<{ n: number; result: "yes" | "no" | "scalar" }>(
      `select settle_market($1) as n, (select result from markets where id = $1) as result`, [id]);
    await c.query("commit");
    return { picks: rows[0]!.n, result: rows[0]!.result };
  } catch (err) {
    await c.query("rollback").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
}

function describe(p: StuckMarket): string {
  const dollars = `$${(p.stakeCents / 100).toFixed(2)}`;
  return `• ${p.title} [${p.ticker ?? "no Kalshi ticker"}]: ${p.detail}; ${p.openPicks} open pick${p.openPicks === 1 ? "" : "s"}, ${dollars} staked; market ${p.marketId}`;
}

/** Alert the stuck markets that are due (new, changed, or past the repeat time), record that, and forget the ones that cleared. */
async function alertStuck(db: Db, alert: Alert, stuck: StuckMarket[], stillOpen: string[], repeatMinutes: number, startedAt: Date): Promise<number> {
  const ids = stuck.map((s) => s.marketId);
  const { rows } = await db.query<{ market_id: string; problem: string; due: boolean }>(
    `select market_id, last_alerted_at < now() - make_interval(mins => $2) as due
       from settlement_alerts where market_id = any($1::uuid[])`, [ids, repeatMinutes]);
  const known = new Map(rows.map((r) => [r.market_id, r]));
  // Time alone decides a repeat. A market that flaps (missing, then back, then missing) or swaps problem kind must not
  // re-alert faster than the repeat time, so the record is kept while the market still has open picks.
  const due = stuck.filter((s) => { const k = known.get(s.marketId); return !k || k.due; });

  if (due.length) {
    await alert(alertText({
      severity: "failed", job: JOB, startedAt,
      headline: `settlement: ${due.length} market${due.length === 1 ? " is" : "s are"} stuck, picks left open`,
      note: `Nothing was paid or voided for these. The job re-checks them every run; this alert repeats every ${repeatMinutes} min until they settle. ` +
        `Fix by hand (STO-71 will add tools).\n${due.slice(0, MAX_LISTED).map(describe).join("\n")}` +
        (due.length > MAX_LISTED ? `\n…and ${due.length - MAX_LISTED} more (see pipeline_runs outputs.stuck)` : ""),
    }));   // an alert that can't be sent is logged by the alert itself, never thrown
    await db.query(
      `insert into settlement_alerts (market_id, problem) select * from unnest($1::uuid[], $2::text[])
       on conflict (market_id) do update set problem = excluded.problem, last_alerted_at = now()`,
      [due.map((d) => d.marketId), due.map((d) => d.kind)]);
  }
  // Only a market that settled (no open picks left, or not checked at all anymore) leaves the table.
  await db.query(`delete from settlement_alerts where not (market_id = any($1::uuid[]))`, [stillOpen]);
  return due.length;
}

/** Markets that still have an open pick: a stuck market's alert record lives exactly as long as this. */
async function stillOpenIds(db: Db): Promise<string[]> {
  const { rows } = await db.query<{ market_id: string }>(`select distinct market_id from picks where status = 'open'`);
  return rows.map((r) => r.market_id);
}

export async function runSettlement(
  db: Db, opts: { alert: Alert; date?: string; source?: MarketSource<kalshi.KalshiMarket> },
): Promise<SettleSummary> {
  const source = opts.source ?? kalshi.kalshiSource;
  const slateDate = await resolveSlateDate(db, opts.date);
  return withRun(db, JOB, slateDate, async () => {
    const startedAt = new Date();
    const cfg = await loadSettlementConfig(db);   // inside the run, so a bad row leaves a failed pipeline_runs row
    await kalshi.useKalshiConfig(db);

    // Picked, unsettled markets whose game has tipped off. "Open pick" is the source of truth for what still needs
    // settling, so a market whose result was written but not paid (a crash between the two) is picked up again here.
    const { rows } = await db.query<{ id: string; title: string; result: Candidate["result"]; ticker: string | null; minutes_since_tip: number; open_picks: number; stake_cents: number }>(
      `select m.id, m.title, m.result, x.external_id as ticker,
              floor(extract(epoch from now() - g.tip_off_at) / 60)::int as minutes_since_tip,
              count(p.id)::int as open_picks, sum(p.stake_cents)::int as stake_cents
         from markets m
         join games g on g.id = m.game_id
         join picks p on p.market_id = m.id and p.status = 'open'
         left join external_ids x on x.market_id = m.id and x.source = $1 and x.kind = 'market'
        where g.tip_off_at <= now()
        group by m.id, x.external_id, g.tip_off_at
        order by m.id`, [kalshi.SOURCE]);
    const candidates: Candidate[] = rows.map((r) => ({
      id: r.id, title: r.title, result: r.result, ticker: r.ticker,
      minutesSinceTip: r.minutes_since_tip, openPicks: r.open_picks, stakeCents: r.stake_cents,
    }));
    const summary: SettleSummary = { slateDate, checked: candidates.length, settled: [], picksSettled: 0, waiting: 0, stuck: [], alerted: 0 };

    const stuck = (c: Candidate, kind: ProblemKind, detail: string): StuckMarket =>
      ({ marketId: c.id, title: c.title, ticker: c.ticker, kind, detail, openPicks: c.openPicks, stakeCents: c.stakeCents });

    // What to settle: (market, result to write or null when already stored).
    const toSettle: { c: Candidate; result: "yes" | "no" | "scalar" | null }[] = [];
    const toAsk = candidates.filter((c) => c.result === null);
    for (const c of candidates) if (c.result !== null) toSettle.push({ c, result: null });

    const askable = toAsk.filter((c) => c.ticker !== null);
    for (const c of toAsk.filter((c) => c.ticker === null)) summary.stuck.push(stuck(c, "not_at_source", "no Kalshi ticker on file, so nothing can tell us the result"));

    // Settle what's already decided before asking Kalshi, so a Kalshi outage can't hold back money we already know how to pay.
    const failures: string[] = [];
    const settle = async (list: typeof toSettle) => {
      for (const { c, result } of [...list].sort((x, y) => (x.c.id < y.c.id ? -1 : 1))) {
        try {
          const done = await settleOne(db, c.id, result);
          if (done.picks === 0) continue;   // another run got there first
          summary.picksSettled += done.picks;
          summary.settled.push({ marketId: c.id, title: c.title, result: done.result, picksSettled: done.picks });
        } catch (err) {
          failures.push(`${c.title} (${c.id}): ${err instanceof Error ? err.message : err}`);
        }
      }
    };
    await settle(toSettle);

    if (askable.length) {
      const byTicker = new Map(askable.map((c) => [c.ticker!, c]));
      const markets = await source.getByIds([...byTicker.keys()]);
      const rowsByTicker = new Map<string, kalshi.KalshiMarket[]>();
      for (const m of markets) if (byTicker.has(m.ticker)) rowsByTicker.set(m.ticker, [...(rowsByTicker.get(m.ticker) ?? []), m]);
      const final: typeof toSettle = [];
      for (const c of askable) {
        const copies = rowsByTicker.get(c.ticker!) ?? [];
        // Kalshi sending one ticker twice with different answers: never pick one (last-row-wins would pay on order).
        if (new Set(copies.map((x) => `${x.status}|${x.result}`)).size > 1) {
          summary.stuck.push(stuck(c, "unrecognised_result", `Kalshi returned ${copies.length} conflicting rows for ${c.ticker}: ${copies.map((x) => `${x.status}/${JSON.stringify(x.result)}`).join(", ")}`));
          continue;
        }
        const m = copies[0];
        if (!m) { summary.stuck.push(stuck(c, "not_at_source", `Kalshi returned no data for ${c.ticker}`)); continue; }
        const o = marketOutcome(m);
        if (o.kind === "final") final.push({ c, result: o.result });
        else if (o.kind === "unrecognised") summary.stuck.push(stuck(c, "unrecognised_result", `Kalshi finalized it with result ${JSON.stringify(o.result)}; expected yes, no or scalar`));
        else if (c.minutesSinceTip >= cfg.settlementStuckAfterMinutes) {
          summary.stuck.push(stuck(c, "not_finalized", `Kalshi status "${o.status}" ${Math.floor(c.minutesSinceTip / 60)}h ${c.minutesSinceTip % 60}m after tip-off (limit ${cfg.settlementStuckAfterMinutes} min)`));
        } else summary.waiting++;
      }
      await settle(final);
    }

    summary.stuck.sort((a, b) => (a.marketId < b.marketId ? -1 : 1));
    summary.alerted = await alertStuck(db, opts.alert, summary.stuck, await stillOpenIds(db), cfg.settlementAlertRepeatMinutes, startedAt);
    if (failures.length) throw new Error(`could not settle ${failures.length} market(s); the others were settled: ${failures.join("; ")}`);
    return summary;
  });
}
