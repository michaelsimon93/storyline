// ESPN's public site API (undocumented: see ADR-005). Every response is shape-checked,
// so a breaking change fails loudly instead of writing bad data.

import { fetchJson, HttpError, type FetchOptions } from "../lib/http.js";
import type { RosterPlayer } from "../domain/names.js";
import { mostSevere } from "../domain/injuryStatus.js";
import { parseLiveSummary, type LiveSummary } from "../domain/espnLive.js";

/** This provider's name in external_ids (ADR-021). */
export const SOURCE = "espn";

// ESPN serves the same /apis/site/v2 API from two hosts. From Dec 2 2026 site.api.espn.com answers Railway with
// 403 "Access Denied" (the CDN blocks the worker's cloud IP), while site.web.api.espn.com answers normally (STO-153).
// So site.web.api is the primary host, and a 403 retries once on the other (see fetchEspn).
export const WEB_HOST = "site.web.api.espn.com";
export const API_HOST = "site.api.espn.com";
export const BASE = `https://${WEB_HOST}/apis/site/v2/sports/basketball/nba`;
/** Per-athlete endpoints (game log, splits) are under /apis/common/v3, served from the web host. */
export const WEB_BASE = `https://${WEB_HOST}/apis/common/v3/sports/basketball/nba`;

/** The same /apis/site/v2 URL on the other ESPN host. Undefined for any other URL (e.g. the game log, whose path only the web host is known to serve). */
function otherHost(url: string): string | undefined {
  const u = new URL(url);
  if (!u.pathname.startsWith("/apis/site/v2/")) return undefined;
  if (u.hostname === WEB_HOST) u.hostname = API_HOST;
  else if (u.hostname === API_HOST) u.hostname = WEB_HOST;
  else return undefined;
  return u.href;
}

/**
 * fetchJson for ESPN. A 403 is a block of this host, not a bad request, so a /apis/site/v2 call is retried once on the
 * other host. If that fails too, the first error is thrown (it names the primary URL). Every other error (429, 5xx,
 * timeout, 404) is fetchJson's to handle, and is not retried on the other host.
 */
export async function fetchEspn<T>(url: string, opts?: FetchOptions): Promise<T> {
  // One deadline for both hosts: the retry gets what's left of the caller's time, not a fresh one (qa, PR 163), so a
  // live-stats run can't overrun its 15s poll.
  const end = opts?.deadlineMs === undefined ? undefined : Date.now() + opts.deadlineMs;
  try {
    return await fetchJson<T>(url, opts);
  } catch (err) {
    const alt = err instanceof HttpError && err.status === 403 ? otherHost(url) : undefined;
    if (!alt) throw err;
    const left = end === undefined ? undefined : end - Date.now();
    if (left !== undefined && left <= 0) throw err;
    try {
      return await fetchJson<T>(alt, left === undefined ? opts : { ...opts, deadlineMs: left });
    } catch {
      throw err;
    }
  }
}

export interface EspnTeam {
  espnId: string;
  abbr: string;
  name: string;
}

export interface EspnGame {
  eventId: string;
  startsAt: string; // ISO UTC
  status: "scheduled" | "in_progress" | "final" | "postponed" | "canceled";
  home: EspnTeam;
  away: EspnTeam;
  broadcasts: { market: string; names: string[] }[];
}

export interface EspnRosterPlayer extends RosterPlayer {
  injuryStatus: string | null; // ESPN's own string for the most severe injury: "Out", "Day-To-Day", ...
  headshotUrl: string | null;
  /** Kept as text ("0", "00", "23" are different numbers). Null when ESPN has none: 6 of 531 on 2026-12-04. */
  jersey: string | null;
}

function mapStatus(name: string): EspnGame["status"] {
  switch (name) {
    case "STATUS_SCHEDULED": return "scheduled";
    case "STATUS_IN_PROGRESS": case "STATUS_HALFTIME": case "STATUS_END_PERIOD": return "in_progress";
    case "STATUS_FINAL": return "final";
    case "STATUS_POSTPONED": return "postponed";
    case "STATUS_CANCELED": return "canceled";
    default: return "scheduled";
  }
}

function must<T>(v: T | undefined | null, what: string): T {
  if (v === undefined || v === null) throw new Error(`ESPN response missing ${what}`);
  return v;
}

/** Games on an ET calendar date (YYYY-MM-DD). */
export async function getGames(isoDate: string, opts?: FetchOptions): Promise<EspnGame[]> {
  const data = await fetchEspn<any>(`${BASE}/scoreboard?dates=${isoDate.replaceAll("-", "")}`, opts);
  const events = must<any[]>(data.events, "events");

  return events.map((e) => {
    const comp = must<any>(e.competitions?.[0], "competition");
    const team = (side: "home" | "away"): EspnTeam => {
      const c = must<any>(comp.competitors?.find((x: any) => x.homeAway === side), `${side} competitor`);
      return { espnId: String(c.team.id), abbr: must(c.team.abbreviation, "team abbr"), name: c.team.displayName };
    };
    return {
      eventId: String(must(e.id, "event id")),
      startsAt: must(e.date, "event date"),
      status: mapStatus(e.status?.type?.name ?? ""),
      home: team("home"),
      away: team("away"),
      broadcasts: (comp.broadcasts ?? []).map((b: any) => ({ market: b.market, names: b.names ?? [] })),
    };
  });
}

/** A jersey number the database can store ("0", "00", "23"), else null: a cosmetic field must not fail the ingest. */
function jerseyOf(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const t = String(raw).trim();
  return /^\d{1,2}$/.test(t) ? t : null;
}

export async function getRoster(teamEspnId: string): Promise<EspnRosterPlayer[]> {
  const data = await fetchEspn<any>(`${BASE}/teams/${teamEspnId}/roster`);
  const athletes = must<any[]>(data.athletes, "roster athletes");
  return athletes.map((a) => ({
    espnId: String(must(a.id, "athlete id")),
    fullName: must(a.fullName, "athlete name"),
    injuryStatus: mostSevere(((a.injuries ?? []) as { status?: unknown }[]).map((i) => String(i?.status ?? "")))?.raw ?? null, // all injuries, worst wins (STO-90)
    headshotUrl: a.headshot?.href || null,
    jersey: jerseyOf(a.jersey),
  }));
}

/** One game's live (or final) score and box score, from its summary (STO-23). Shape-checked by parseLiveSummary. */
export async function getLiveSummary(eventId: string, opts?: FetchOptions): Promise<LiveSummary> {
  return parseLiveSummary(await fetchEspn<unknown>(`${BASE}/summary?event=${encodeURIComponent(eventId)}`, opts));
}
