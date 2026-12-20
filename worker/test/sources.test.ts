import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as espn from "../src/sources/espn.js";
import * as kalshi from "../src/sources/kalshi.js";
import { HttpError } from "../src/lib/http.js";
import { fixture, installFetch, json, slateRoutes } from "./helpers/mockFetch.js";

// Mocked Kalshi calls needn't be spaced out (STO-212); the spacing itself is tested in kalshi.test.ts.
kalshi.setRequestIntervalMs(0);

let restore = () => {};
afterEach(() => restore());

test("ESPN scoreboard parses games, teams, tip-off, broadcasts", async () => {
  restore = installFetch(slateRoutes).restore;
  const games = await espn.getGames("2026-11-13");
  assert.equal(games.length, 1);
  const g = games[0]!;
  assert.equal(g.away.abbr, "MIL");
  assert.equal(g.home.abbr, "ORL");
  assert.equal(g.status, "scheduled");
  assert.equal(g.startsAt, "2026-11-14T00:00Z");
  assert.deepEqual(g.broadcasts[0]?.names, ["MyMi", "Bucks App"]);
});

test("ESPN roster parses players and injury status", async () => {
  restore = installFetch(slateRoutes).restore;
  const roster = await espn.getRoster("19"); // Orlando
  assert.ok(roster.length > 10);
  const suggs = roster.find((p) => p.fullName === "Jalen Suggs");
  assert.equal(suggs?.injuryStatus, "Out");
});

test("ESPN roster: a player with several injuries gets the most severe, not the first listed (STO-90)", async () => {
  restore = installFetch(() => json({ athletes: [
    { id: "1", fullName: "Two Injuries", injuries: [{ status: "Day-To-Day" }, { status: "Out" }] },
    { id: "2", fullName: "Healthy", injuries: [] },
    { id: "3", fullName: "Blank", injuries: [{ status: "" }] },
  ] })).restore;
  const roster = await espn.getRoster("19");
  assert.deepEqual(roster.map((p) => p.injuryStatus), ["Out", null, null]);
});

test("ESPN shape change fails loudly instead of writing bad data", async () => {
  restore = installFetch(() => json({ notEvents: [] })).restore;
  await assert.rejects(espn.getGames("2026-11-13"), /missing events/);
});

// STO-153: ESPN's CDN blocks site.api.espn.com from Railway (403 "Access Denied"); site.web.api.espn.com answers.
const SCOREBOARD = () => json(fixture("espn-scoreboard-20261113.json"));

test("ESPN calls go to the web host first", async () => {
  const m = installFetch((url) => (url.hostname === espn.WEB_HOST ? SCOREBOARD() : undefined));
  restore = m.restore;
  await espn.getGames("2026-11-13");
  assert.deepEqual(m.calls.map((c) => new URL(c).hostname), [espn.WEB_HOST]);
});

test("ESPN: a 403 from the web host is retried once on the other host", async () => {
  const m = installFetch((url) => (url.hostname === espn.WEB_HOST ? json({}, 403) : url.hostname === espn.API_HOST ? SCOREBOARD() : undefined));
  restore = m.restore;
  const games = await espn.getGames("2026-11-13");
  assert.equal(games.length, 1);
  assert.deepEqual(m.calls.map((c) => new URL(c).hostname), [espn.WEB_HOST, espn.API_HOST]);
  assert.equal(new URL(m.calls[0]!).pathname, new URL(m.calls[1]!).pathname, "same path on both hosts");
});

test("ESPN: a 403 on both hosts fails with the first error, after exactly two calls", async () => {
  const m = installFetch(() => json({}, 403));
  restore = m.restore;
  await assert.rejects(espn.getGames("2026-11-13"), (e: unknown) =>
    e instanceof HttpError && e.status === 403 && e.url.includes(espn.WEB_HOST));
  assert.equal(m.calls.length, 2);
});

test("ESPN: other errors are not retried on the other host", async () => {
  const m = installFetch(() => json({}, 404));
  restore = m.restore;
  await assert.rejects(espn.getGames("2026-11-13"), (e: unknown) => e instanceof HttpError && e.status === 404);
  assert.equal(m.calls.length, 1);
});

test("ESPN: a 429 or 5xx is not retried on the other host, once fetchJson is out of retries", async () => {
  for (const status of [429, 503]) {
    const m = installFetch(() => json({}, status));
    restore = m.restore;
    await assert.rejects(espn.fetchEspn(`${espn.BASE}/injuries`, { retries: 0 }), (e: unknown) => e instanceof HttpError && e.status === status);
    assert.equal(m.calls.length, 1, `status ${status}`);
    m.restore();
  }
});

// Attacks STO-264 "one summary's deadline is shorter than the poll interval": the 403 retry on the other host must share the caller's deadline, not start a fresh one.
test("ESPN: the 403 retry on the other host stays inside the caller's deadline", async () => {
  const original = globalThis.fetch;
  restore = () => { globalThis.fetch = original; };
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname === espn.WEB_HOST) { await new Promise((r) => setTimeout(r, 300)); return json({}, 403); }   // a slow 403
    return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason)));   // other host hangs
  }) as typeof fetch;
  const keepAlive = setTimeout(() => {}, 5_000);   // AbortSignal.timeout's timer doesn't hold the event loop open
  const started = Date.now();
  await assert.rejects(espn.getLiveSummary("401910133", { deadlineMs: 400 }));
  const took = Date.now() - started;
  clearTimeout(keepAlive);
  assert.ok(took < 400 + 150, `a 400ms deadline took ${took}ms: the other host got a fresh deadline`);
});

test("ESPN: a 403 on the game log has no other host to try", async () => {
  const m = installFetch(() => json({}, 403));
  restore = m.restore;
  await assert.rejects(espn.fetchEspn(`${espn.WEB_BASE}/athletes/1/gamelog`), (e: unknown) => e instanceof HttpError && e.status === 403);
  assert.equal(m.calls.length, 1);
});

test("Kalshi listMarkets follows pagination cursors", async () => {
  const pages: Record<string, unknown> = {
    "": { markets: [{ ticker: "A" }], cursor: "p2" },
    p2: { markets: [{ ticker: "B" }], cursor: "p3" },
    p3: { markets: [{ ticker: "C" }], cursor: "" },
  };
  const m = installFetch((url) => json(pages[url.searchParams.get("cursor") ?? ""]));
  restore = m.restore;
  const markets = await kalshi.listMarkets("KXNBAPTS");
  assert.deepEqual(markets.map((x) => x.ticker), ["A", "B", "C"]);
  assert.equal(m.calls.length, 3);
});

test("Kalshi listMarkets returns a market once when pages overlap, keeping the later copy", async () => {
  const pages: Record<string, unknown> = {
    "": { markets: [{ ticker: "A", status: "active" }, { ticker: "B" }], cursor: "p2" },
    p2: { markets: [{ ticker: "A", status: "closed" }, { ticker: "C" }], cursor: "" },
  };
  restore = installFetch((url) => json(pages[url.searchParams.get("cursor") ?? ""])).restore;
  const markets = await kalshi.listMarkets("KXNBAPTS");
  assert.deepEqual(markets.map((x) => x.ticker), ["A", "B", "C"]);
  assert.equal(markets[0]!.status, "closed");
});

test("kalshiSource is the MarketSource over listMarkets and getMarkets", async () => {
  const m = installFetch((url) =>
    url.searchParams.has("tickers")
      ? json({ markets: [{ ticker: "T1" }, { ticker: "T2" }] })
      : json({ markets: [{ ticker: "A" }], cursor: "" }));
  restore = m.restore;
  assert.equal(kalshi.kalshiSource.name, kalshi.SOURCE);
  assert.deepEqual((await kalshi.kalshiSource.listOpen("KXNBAPTS")).map((x) => x.ticker), ["A"]);
  assert.deepEqual((await kalshi.kalshiSource.getByIds(["T1", "T2"])).map((x) => x.ticker), ["T1", "T2"]);
});

test("ESPN roster: jersey is kept as text, and a missing or blank one is null (STO-148)", async () => {
  restore = installFetch(() => json({ athletes: [
    { id: "1", fullName: "Double Zero", jersey: "00", headshot: { href: "https://a.espncdn.com/x.png" } },
    { id: "2", fullName: "No Number" },
    { id: "3", fullName: "Blank Number", jersey: " ", headshot: { href: "" } },
    { id: "4", fullName: "Too Long", jersey: "100" },
    { id: "5", fullName: "Letter", jersey: "0A" },
    { id: "6", fullName: "Odd Shape", jersey: { n: 7 } },
    { id: "7", fullName: "Numeric", jersey: 23 },
  ] })).restore;
  const roster = await espn.getRoster("19");
  assert.deepEqual(roster.map((p) => p.jersey), ["00", null, null, null, null, null, "23"], "only 1-2 digits survive");
  assert.deepEqual(roster.slice(0, 3).map((p) => p.headshotUrl), ["https://a.espncdn.com/x.png", null, null], "a blank href is no headshot");
});

test("ESPN roster fixture carries real jersey numbers (STO-148)", async () => {
  restore = installFetch(slateRoutes).restore;
  const roster = await espn.getRoster("19");
  assert.ok(roster.filter((p) => p.jersey !== null).length > 10);
  assert.ok(roster.every((p) => p.jersey === null || /^\d{1,2}$/.test(p.jersey)));
});
