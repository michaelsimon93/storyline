// ESPN's game summary parsed for live stats (STO-254). Fixtures are the recorded OKC @ CHA summary from Dec 18 2026,
// trimmed to six players: once in Q3 (6:20 left) and once final. Status variants (halftime, end of a period, overtime)
// change only status.type.name and status.period on the live copy: the parser reads nothing else from the status.

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLiveSummary, periodLabel, periodName } from "../src/domain/espnLive.js";
import { getLiveSummary } from "../src/sources/espn.js";
import { fixture, installFetch, json } from "./helpers/mockFetch.js";

const live = () => structuredClone(fixture("espn-summary-401910133-live.json")) as any;
const final = () => structuredClone(fixture("espn-summary-401910133-final.json")) as any;
const SGA = "4278073", BARNHIZER = "4684208", ONEALE = "2583632";

test("a live summary: score by side, Q3, and each player's box stats read by key name", () => {
  const s = parseLiveSummary(live());
  assert.equal(s.phase, "live");
  assert.equal(s.periodLabel, "Q3");
  assert.equal(s.period, 3);
  assert.deepEqual(s.home, { espnTeamId: "30", score: 76 });
  assert.deepEqual(s.away, { espnTeamId: "25", score: 69 });
  assert.deepEqual(s.players.get(SGA), { minutes: 22, points: 9, rebounds: 2, assists: 4, offensiveRebounds: 1, blocks: 0,
    fouls: 1, fgMade: 3, fgAttempted: 15, threesMade: 1, threesAttempted: 5 });
});

test("a player who hasn't checked in yet is listed with no stats, not dropped (ESPN marks him did-not-play mid-game)", () => {
  const s = parseLiveSummary(live());
  assert.ok(s.players.has(BARNHIZER));
  assert.equal(s.players.get(BARNHIZER), null);
  // ...and by the final he had played a minute.
  assert.equal(parseLiveSummary(final()).players.get(BARNHIZER)?.minutes, 1);
});

test("a final summary has no period or clock: it reads FINAL, with the final box score", () => {
  const s = parseLiveSummary(final());
  assert.equal(s.phase, "final");
  assert.equal(s.periodLabel, "FINAL");
  assert.equal(s.period, null);
  assert.deepEqual([s.away.score, s.home.score], [109, 121]);
  assert.equal(s.players.get(SGA)?.points, 20);
  assert.equal(s.players.get(ONEALE), null, "a true did-not-play stays with no stats");
});

test("breaks and overtime: HALF, END Q3, OT, 2OT, END OT", () => {
  const at = (name: string, period: number) => { const d = live(); d.header.competitions[0].status.type.name = name; d.header.competitions[0].status.period = period; return parseLiveSummary(d); };
  assert.deepEqual([at("STATUS_HALFTIME", 2).periodLabel, at("STATUS_HALFTIME", 2).phase], ["HALF", "break"]);
  assert.equal(at("STATUS_END_PERIOD", 3).periodLabel, "END Q3");
  assert.equal(at("STATUS_IN_PROGRESS", 5).periodLabel, "OT");
  assert.equal(at("STATUS_IN_PROGRESS", 6).periodLabel, "2OT");
  assert.equal(at("STATUS_END_PERIOD", 5).periodLabel, "END OT");
  assert.equal(periodName(1), "Q1");
  assert.equal(periodLabel("STATUS_SOMETHING_NEW", 4).label, "Q4", "an unknown status name still reads by its period");
});

test("the game clock: ESPN's displayClock while live; none at breaks, final, or when it's missing or odd", () => {
  assert.equal(parseLiveSummary(live()).clock, "6:20");
  const withStatus = (name: string, clock?: unknown) => {
    const d = live(); const st = d.header.competitions[0].status; st.type.name = name;
    if (clock === undefined) delete st.displayClock; else st.displayClock = clock;
    return parseLiveSummary(d).clock;
  };
  assert.equal(withStatus("STATUS_IN_PROGRESS", "45.3"), "45.3", "under a minute ESPN shows tenths");
  assert.equal(withStatus("STATUS_HALFTIME", "0.0"), null, "at a break the clock is stale");
  assert.equal(withStatus("STATUS_END_PERIOD", "0.0"), null);
  assert.equal(parseLiveSummary(final()).clock, null);
  assert.equal(withStatus("STATUS_IN_PROGRESS"), null, "no clock hides the clock but still parses the score");
  assert.equal(withStatus("STATUS_IN_PROGRESS", "6:20 - 3rd"), null, "an odd value is dropped, not stored");
});

test("just after tip-off there's no box score yet: a score row and no players", () => {
  const d = live(); delete d.boxscore;
  const s = parseLiveSummary(d);
  assert.equal(s.players.size, 0);
  assert.equal(s.home.score, 76);
});

// Prod, Dec 19-20 2026: ESPN sent "-" and "--" as a live player's minutes (16 failed runs, 346 more with a game dropped,
// STO-269). FG parsed fine before minutes threw, so the rest of that row was real counts. Recorded final box scores for
// those games have no dashes, so this is live-only; the fixture is the recorded live summary with minutes swapped in.
test("a live player whose minutes ESPN shows as - or -- reads 0 minutes, keeps his stats, and doesn't drop the game", () => {
  for (const dash of ["--", "-"]) {
    const d = live(); d.boxscore.players[0].statistics[0].athletes[0].stats[0] = dash;
    const s = parseLiveSummary(d);
    assert.deepEqual(s.players.get(SGA), { minutes: 0, points: 9, rebounds: 2, assists: 4, offensiveRebounds: 1, blocks: 0,
      fouls: 1, fgMade: 3, fgAttempted: 15, threesMade: 1, threesAttempted: 5 }, `minutes ${dash}`);
    assert.equal(s.home.score, 76, "the game's score is still read");
  }
  const odd = live(); odd.boxscore.players[0].statistics[0].athletes[0].stats[0] = "22:14";
  assert.throws(() => parseLiveSummary(odd), /minutes is not a count/, "any other non-count still fails loudly");
  const dashedPoints = live(); dashedPoints.boxscore.players[0].statistics[0].athletes[0].stats[1] = "--";
  assert.throws(() => parseLiveSummary(dashedPoints), /points is not a count/, "only minutes tolerates the dash");
});

test("reordered stat columns still land in the right place", () => {
  const d = live();
  for (const t of d.boxscore.players) {
    const st = t.statistics[0];
    st.keys.reverse();
    for (const a of st.athletes) a.stats.reverse();
  }
  assert.equal(parseLiveSummary(d).players.get(SGA)?.points, 9);
});

test("a shape we don't know fails loudly instead of writing bad numbers", () => {
  const noScore = live(); noScore.header.competitions[0].competitors[0].score = "";
  assert.throws(() => parseLiveSummary(noScore), /home score/);
  const badFg = live(); badFg.boxscore.players[0].statistics[0].athletes[0].stats[2] = "4/5";
  assert.throws(() => parseLiveSummary(badFg), /FG is not made-attempted/);
  const noPoints = live(); noPoints.boxscore.players[0].statistics[0].keys[1] = "pts";
  assert.throws(() => parseLiveSummary(noPoints), /no points column/);
  const noPeriod = live(); delete noPeriod.header.competitions[0].status.period;
  assert.throws(() => parseLiveSummary(noPeriod), /no period/);
});

test("the client asks the web host's summary route for the event", async () => {
  const f = installFetch((url) => url.pathname.endsWith("/summary") && url.searchParams.get("event") === "401910133" ? json(live()) : undefined);
  try {
    const s = await getLiveSummary("401910133");
    assert.equal(s.periodLabel, "Q3");
    assert.match(f.calls[0]!, /^https:\/\/site\.web\.api\.espn\.com\/apis\/site\/v2\/sports\/basketball\/nba\/summary\?event=401910133$/);
  } finally { f.restore(); }
});

// Attacks: ESPN's pre-tip status (scheduled, period 0, seen at tip-off before the summary catches up) read as "Q0" live.
test("a summary still pre-game (period 0) is never read as a live Q0", () => {
  const d = live(); d.header.competitions[0].status = { period: 0, type: { name: "STATUS_SCHEDULED" } };
  let s: ReturnType<typeof parseLiveSummary> | null = null;
  try { s = parseLiveSummary(d); } catch { /* refusing it is fine: the job skips that game */ }
  assert.ok(s === null || (s.periodLabel !== "Q0" && s.period !== 0), `read as ${s?.phase} ${s?.periodLabel}`);
});

// Attacks: ESPN listing one athlete twice; the later row silently replaces the first, which can flip played to false.
test("an athlete listed twice fails loudly instead of the last row winning", () => {
  const d = live();
  const athletes = d.boxscore.players[0].statistics[0].athletes;
  const sga = athletes.find((a: any) => a.athlete.id === SGA);
  athletes.push({ ...structuredClone(sga), stats: [] });
  assert.throws(() => parseLiveSummary(d), /SGA|4278073|twice|duplicate/i, "a duplicate athlete must throw, not overwrite");
});
