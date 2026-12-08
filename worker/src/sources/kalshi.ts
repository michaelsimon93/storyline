// Kalshi public market data (no API key). Calls are spaced out and retried with
// backoff, since Kalshi returns 429 after a handful of rapid requests (ADR-003).

import { fetchJson, sleep, type FetchOptions } from "../lib/http.js";
import { loadKalshiConfig } from "../lib/config.js";
import type { Db } from "../lib/db.js";
import type { MarketSource } from "./types.js";

const BASE = "https://external-api.kalshi.com/trade-api/v2";

/** This provider's name in external_ids (ADR-021). Its IDs there: market tickers, team abbreviations,
 *  player IDs and game keys. */
export const SOURCE = "kalshi";
// Why: the gap between requests is app_config's kalshi_request_interval_ms (ADR-018, STO-212), so it can be raised
// during a 429 storm without a deploy, and tests can set it to 0. It's module state on purpose: ingest, the poller and
// settlement can run at the same time, and they must share one spacing, not each keep their own.
let intervalMs: number | undefined;
let nextSlotAt = 0;

/** Set the gap between Kalshi requests. Jobs call useKalshiConfig(); unit tests call this directly. */
export function setRequestIntervalMs(ms: number): void {
  if (!Number.isInteger(ms) || ms < 0) throw new Error(`Kalshi request interval must be a whole number >= 0, got ${ms}`);
  intervalMs = ms;
}

/** Load kalshi_request_interval_ms and apply it. Each job that calls Kalshi runs this first, inside its run. */
export async function useKalshiConfig(db: Db): Promise<void> {
  setRequestIntervalMs((await loadKalshiConfig(db)).kalshiRequestIntervalMs);
}

async function pace(): Promise<void> {
  // No default (ADR-018): calling Kalshi before the setting is loaded is a bug, so fail loudly.
  if (intervalMs === undefined) throw new Error("Kalshi request interval not loaded: call useKalshiConfig(db) first");
  // Reserve the next slot before waiting, so callers that arrive together are spaced out too, not released at once.
  const now = Date.now();
  const at = Math.max(now, nextSlotAt);
  nextSlotAt = at + intervalMs;
  if (at > now) await sleep(at - now);
}

export interface KalshiMarket {
  ticker: string;
  event_ticker: string;
  title: string;
  status: string;
  result: string;
  floor_strike?: number | null;
  strike_type?: string;
  custom_strike?: Record<string, string>;
  yes_bid_dollars?: string;
  yes_ask_dollars?: string;
  no_bid_dollars?: string;
  no_ask_dollars?: string;
  volume_fp?: string;
}

/**
 * All markets in a series with the given status, following pagination. A market that shows up
 * twice (it can shift across pages while we read them) is returned once, as its latest copy.
 */
export async function listMarkets(seriesTicker: string, status = "open"): Promise<KalshiMarket[]> {
  const byTicker = new Map<string, KalshiMarket>();
  let cursor = "";
  do {
    await pace();
    const qs = new URLSearchParams({ series_ticker: seriesTicker, status, limit: "1000" });
    if (cursor) qs.set("cursor", cursor);
    const page = await fetchJson<{ markets: KalshiMarket[]; cursor?: string }>(`${BASE}/markets?${qs}`);
    for (const m of page.markets) byTicker.set(m.ticker, m);
    cursor = page.cursor ?? "";
  } while (cursor);
  return [...byTicker.values()];
}

// Kalshi accepts up to 100 tickers per request on GET /markets?tickers=...
// (an API limit, not a tunable).
const MAX_TICKERS_PER_REQUEST = 100;

/**
 * Specific markets by ticker, in any status. Unlike listMarkets(status: "open"), this also
 * returns markets Kalshi has paused, closed or settled, which the poller needs to see.
 */
export async function getMarkets(tickers: string[], opts: FetchOptions = {}): Promise<KalshiMarket[]> {
  const out: KalshiMarket[] = [];
  for (let i = 0; i < tickers.length; i += MAX_TICKERS_PER_REQUEST) {
    const batch = tickers.slice(i, i + MAX_TICKERS_PER_REQUEST);
    await pace();
    const qs = new URLSearchParams({ tickers: batch.join(","), limit: String(batch.length) });
    const page = await fetchJson<{ markets: KalshiMarket[] }>(`${BASE}/markets?${qs}`, opts);
    out.push(...page.markets);
  }
  return out;
}

/** Kalshi as a MarketSource (ADR-024): what ingest and the poller read markets through. */
export const kalshiSource: MarketSource<KalshiMarket> = {
  name: SOURCE,
  listOpen: (series) => listMarkets(series),
  getByIds: (tickers, opts) => getMarkets(tickers, opts),
};
