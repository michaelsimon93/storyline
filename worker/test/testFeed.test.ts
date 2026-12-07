// The Discord test feed (STO-40): which channel it posts to, when it's off, and that a failed
// post never throws or retries. Plus the ingest summary message.

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { testFeed } from "../src/lib/testFeed.js";
import { postPublish } from "../src/lib/publishText.js";
import { webhookAlert } from "../src/lib/alert.js";
import { ingestSummaryText, settlementSummaryText, storySummaryMessages } from "../src/lib/feedText.js";
import type { StorySummary } from "../src/jobs/stories.js";
import type { SettleSummary } from "../src/jobs/settle.js";
import type { IngestSummary } from "../src/jobs/ingest.js";
import { installFetch, json } from "./helpers/mockFetch.js";

let restore = () => {};
afterEach(() => restore());

const TEST_URL = "https://discord.test/api/webhooks/test";
const ALERT_URL = "https://discord.test/api/webhooks/alerts";

/** Record every POST body by URL; reply with `status`. */
function captureFetch(status = 204) {
  const original = globalThis.fetch;
  const posts: { url: string; body: any }[] = [];
  globalThis.fetch = (async (input: any, init: any) => {
    posts.push({ url: String(input), body: JSON.parse(init.body) });
    return new Response(null, { status });
  }) as typeof fetch;
  restore = () => { globalThis.fetch = original; };
  return posts;
}

test("the feed posts only to DISCORD_TEST_WEBHOOK_URL, never the alerts webhook", async () => {
  const posts = captureFetch();
  const feed = testFeed({ DISCORD_TEST_WEBHOOK_URL: TEST_URL, ALERT_WEBHOOK_URL: ALERT_URL }, () => {});
  await feed.post("hello @everyone");
  assert.deepEqual(posts.map((p) => p.url), [TEST_URL]);
  assert.equal(posts[0]!.body.content, "hello @everyone");
  assert.deepEqual(posts[0]!.body.allowed_mentions, { parse: [] }, "text in a post must never ping the channel");
});

test("alerts never post to the test feed's webhook", async () => {
  const posts = captureFetch();
  const saved = { a: process.env.ALERT_WEBHOOK_URL, t: process.env.DISCORD_TEST_WEBHOOK_URL };
  delete process.env.ALERT_WEBHOOK_URL;
  process.env.DISCORD_TEST_WEBHOOK_URL = TEST_URL;
  const errors: string[] = [];
  const originalError = console.error;
  console.error = (line: string) => { errors.push(line); };
  try {
    await webhookAlert()("ingest failed");
  } finally {
    console.error = originalError;
    for (const [k, v] of [["ALERT_WEBHOOK_URL", saved.a], ["DISCORD_TEST_WEBHOOK_URL", saved.t]] as const) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
  }
  assert.equal(posts.length, 0, "with ALERT_WEBHOOK_URL unset, an alert is logged, not sent anywhere");
  assert.match(errors.join("\n"), /ALERT_WEBHOOK_URL not set/);
});

test("unset URL: the feed is a no-op and says so once", async () => {
  const posts = captureFetch();
  const logs: string[] = [];
  const feed = testFeed({ ALERT_WEBHOOK_URL: ALERT_URL }, (l) => logs.push(l));
  await feed.post("a");
  await feed.post("b");
  assert.equal(posts.length, 0);
  assert.deepEqual(logs, ["discord test feed off (DISCORD_TEST_WEBHOOK_URL not set)"]);
});

test("DISCORD_TEST_FEED_ENABLED=false turns the feed off while keeping the URL", async () => {
  for (const value of ["false", "0", "off", "no", " OFF "]) {
    const posts = captureFetch();
    const logs: string[] = [];
    const feed = testFeed({ DISCORD_TEST_WEBHOOK_URL: TEST_URL, DISCORD_TEST_FEED_ENABLED: value }, (l) => logs.push(l));
    await feed.post("a");
    assert.equal(posts.length, 0, `value ${JSON.stringify(value)}`);
    assert.match(logs[0]!, /off \(DISCORD_TEST_FEED_ENABLED=/);
    restore();
  }
  // Any other value (or none) leaves it on.
  for (const value of [undefined, "true", "1"]) {
    const posts = captureFetch();
    await testFeed({ DISCORD_TEST_WEBHOOK_URL: TEST_URL, DISCORD_TEST_FEED_ENABLED: value }, () => {}).post("a");
    assert.equal(posts.length, 1, `value ${JSON.stringify(value)}`);
    restore();
  }
});

test("a failed post never throws and is never retried", async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    for (const reply of [() => json({ message: "rate limited" }, 429, { "retry-after": "1" }),
                         () => json({}, 500),
                         () => { throw new Error("network down"); }]) {
      const m = installFetch(reply);
      restore = m.restore;
      await assert.doesNotReject(testFeed({ DISCORD_TEST_WEBHOOK_URL: TEST_URL }, () => {}).post("x"));
      assert.equal(m.calls.length, 1, "exactly one attempt");
      restore();
    }
  } finally {
    console.error = quiet;
  }
});

// ------------------------------------------------------------------ ingest summary message

function summary(over: Partial<IngestSummary> = {}): IngestSummary {
  return {
    slateDate: "2026-11-13", games: 1,
    markets: { KXNBAPTS: 37, KXNBAREB: 46, KXNBAGAME: 2 },
    players: { total: 40, exact: 38, fuzzy: 1, unmatched: ["Bob Jones (ORL)"], ambiguous: [], reissued: [] },
    outOrDoubtful: ["Jalen Suggs (ORL): Out"], unknownInjuryStatus: [], skipped: [], skippedGames: [], snapshots: 85,
    ...over,
  };
}

test("the ingest summary lists games left out of the slate", () => {
  const text = ingestSummaryText(summary({ skippedGames: ["MIL @ ORL: ESPN lists it under 2 events (1, 2); left out"] }));
  assert.match(text, /Skipped games \(1\)\*\*\n• MIL @ ORL: ESPN lists it under 2 events/);
  const allOut = ingestSummaryText(summary({ games: 0, skippedGames: ["MIL @ ORL: left out"] }));
  assert.match(allOut, /Skipped games \(1\)/, "a slate whose only game was left out still says why");
});

test("the ingest summary shows slate, games, markets, matches and what was skipped", () => {
  const text = ingestSummaryText(summary({ skipped: ["KXNBAPTS-26NOV13MILORL-X-25: unknown team XXX"] }));
  assert.match(text, /slate 2026-11-13/);
  assert.match(text, /Games: 1 · Markets: 85 \(PTS 37 · REB 46 · GAME 2\)/);
  assert.match(text, /Players: 39\/40 matched \(38 exact, 1 fuzzy\) · 1 unmatched · 0 ambiguous/);
  assert.match(text, /Unmatched \(1\)\*\*\n• Bob Jones \(ORL\)/);
  assert.match(text, /Skipped markets \(1\)\*\*\n• KXNBAPTS-26NOV13MILORL-X-25: unknown team XXX/);
  assert.match(text, /Out \/ doubtful \(1\)/);
  assert.doesNotMatch(text, /Ambiguous|re-issued/, "empty lists are left out");
});

test("a slate with no games says so", () => {
  assert.equal(ingestSummaryText(summary({ games: 0, markets: {} })),
    "📥 **Ingest · slate 2026-11-13**\nNo games on this slate.");
});

test("long lists are capped and the message stays under Discord's 2000-char limit, counts intact", () => {
  const many = Array.from({ length: 300 }, (_, i) => `KXNBAPTS-26NOV13MILORL-PLAYER${i}-25: some long reason why it failed`);
  const text = ingestSummaryText(summary({
    skipped: many, players: { ...summary().players, unmatched: many, ambiguous: many, reissued: many },
  }));
  assert.ok(text.length < 2000, `got ${text.length}`);
  for (const label of ["Unmatched", "Ambiguous \\(left unmatched\\)", "Kalshi re-issued player ids", "Skipped markets"]) {
    assert.match(text, new RegExp(`${label} \\(300\\)`), `${label}: the count survives even when items are cut`);
  }
  assert.match(text, /…and \d+ more/);
  assert.doesNotMatch(text, /truncated/, "shrinking the lists was enough; nothing was cut mid-message");
});

// ---------------------------------------------------------------- the story summary (STO-76, STO-103)


const storySummary = (n: number): StorySummary => ({
  slateDate: "2026-11-20", runId: 1, found: 90, foundByAngle: { hot_streak: 40, back_from_injury: 20, backup_steps_in: 30 },
  notPlaying: 6, noSignals: 2, noMarket: 31, noMarketSamples: ["Some Player PTS (hot_streak)"], matched: 51, shortlisted: n,
  byAngle: { hot_streak: { matched: 20, quota: 16, fill: 0 }, back_from_injury: { matched: 11, quota: 11, fill: 3 }, backup_steps_in: { matched: 20, quota: 16, fill: 4 } },
  shortlist: Array.from({ length: n }, (_, i) => ({ position: i + 1, angle: ["hot_streak", "back_from_injury", "backup_steps_in"][i % 3]!, stat: "pts" as const, score: 90 - i, player: `Player Number ${i + 1}`, slotKind: i % 7 ? "quota" as const : "fill" as const, summary: "x" })),
  inputs: { calls: 80, failedCalls: 0, skippedRows: 0, playersWithoutInputs: 3, unknownStatuses: [] },
});

test("story summary: the counts and the split per angle come first, so the quota can be checked in Discord", () => {
  const [first] = storySummaryMessages(storySummary(50));
  assert.match(first!, /Found 90 · not playing tonight 6 · no stored signals 2 · no market 31 · matched 51 · \*\*shortlisted 50\*\*/);
  assert.match(first!, /hot_streak: 16 on the list \(16 quota \+ 0 fill\) of 20 matched, 40 found/);
  assert.match(first!, /back_from_injury: 14 on the list \(11 quota \+ 3 fill\) of 11 matched, 20 found/);
});

test("story summary: every shortlisted story shows its angle next to its score, none cut, each message under Discord's limit", () => {
  const msgs = storySummaryMessages(storySummary(50));
  assert.ok(msgs.length > 1, "50 lines don't fit one message");
  assert.ok(msgs.every((m) => m.length <= 1900), msgs.map((m) => m.length).join(","));
  const text = msgs.join("\n");
  for (let i = 1; i <= 50; i++) assert.match(text, new RegExp(`^${i}\\. (hot_streak|back_from_injury|backup_steps_in) · ${91 - i} · Player Number ${i} PTS \\((quota|fill)\\)$`, "m"));
});

test("story summary: an empty day says so and posts one message", () => {
  const s = { ...storySummary(0), found: 0, foundByAngle: {}, byAngle: {}, matched: 0, noMarket: 0, notPlaying: 0, noSignals: 0, noMarketSamples: [], inputs: { calls: 1, failedCalls: 0, skippedRows: 0, playersWithoutInputs: 0, unknownStatuses: [] } };
  const msgs = storySummaryMessages(s);
  assert.equal(msgs.length, 1);
  assert.match(msgs[0]!, /No stories found today\./);
});

// ---------------------------------------------------------------- the deck post (STO-67)

test("the deck post sends embeds with mentions off, pauses between messages, and a failing webhook never throws", async () => {
  const card = { cardId: "c", storyId: "1", playerName: "@everyone", blurb: "@everyone", facts: { signals: [], market: { stat: "points" } } as any, strike: 25, yesPriceCents: 40, noPriceCents: 62, tipOffAt: "2026-11-25T00:30:00Z" };
  const summary = { slateDate: "2026-11-24", curationRunId: 1, asked: 12, published: Array.from({ length: 11 }, () => card), skipped: [{ storyId: "9", reason: "out_of_band" as const, detail: "76c" }] };
  const posts = captureFetch();
  const pauses: number[] = [];
  await postPublish(testFeed({ DISCORD_TEST_WEBHOOK_URL: TEST_URL }, () => {}), summary, async (ms) => { pauses.push(ms); });
  assert.deepEqual(posts.map((p) => p.body.embeds?.length), [10, 1, undefined]);
  assert.ok(posts.every((p) => p.body.allowed_mentions.parse.length === 0));
  assert.match(posts[2]!.body.content, /^Left out/);
  assert.deepEqual(pauses, [500, 500], "a pause before each message after the first");
  restore();

  const many = { ...summary, published: [card], asked: 1, skipped: Array.from({ length: 60 }, (_, i) => ({ storyId: `${i}`, reason: "out_of_band" as const, detail: "x".repeat(100) })) };
  const longPosts = captureFetch();
  await postPublish(testFeed({ DISCORD_TEST_WEBHOOK_URL: TEST_URL }, () => {}), many, async () => {});
  const left = longPosts.slice(1).map((p) => p.body.content as string);
  assert.ok(left.length > 1 && left.every((c) => c.length <= 1800), "a long left-out list continues in more messages");
  assert.equal(left.join("\n").match(/story \d+/g)!.length, 60, "none dropped");
  restore();

  const quiet = console.error; console.error = () => {};
  try {
    const m = installFetch(() => json({ message: "rate limited" }, 429, { "retry-after": "1" }));
    restore = m.restore;
    await assert.doesNotReject(postPublish(testFeed({ DISCORD_TEST_WEBHOOK_URL: TEST_URL }, () => {}), { ...summary, skipped: [] }, async () => {}));
    assert.equal(m.calls.length, 2, "each message tried once, none retried");
  } finally { console.error = quiet; }
});

test("the settlement post names each market's result in words, says void means refunded, and stays under Discord's limit", () => {
  const base: SettleSummary = { slateDate: "2026-11-13", checked: 3, settled: [], picksSettled: 0, waiting: 0, stuck: [], alerted: 0 };
  assert.equal(settlementSummaryText(base), null, "nothing settled, nothing posted");
  const text = settlementSummaryText({ ...base, picksSettled: 5, settled: [
    { marketId: "1", title: "Anthony Black: 25+ points", result: "yes", picksSettled: 2 },
    { marketId: "2", title: "Kyle Kuzma: 20+ points", result: "scalar", picksSettled: 1 },
    { marketId: "3", title: "Magic to win", result: "no", picksSettled: 2 },
  ] })!;
  assert.match(text, /Settled · 5 picks in 3 markets/);
  assert.match(text, /Anthony Black: 25\+ points: Yes · 2 picks/);
  assert.match(text, /Kyle Kuzma: 20\+ points: void, stakes refunded · 1 pick\b/);
  const many = Array.from({ length: 200 }, (_, i) => ({ marketId: String(i), title: `Player ${i}: 20+ points`, result: "yes" as const, picksSettled: 3 }));
  const big = settlementSummaryText({ ...base, picksSettled: 600, settled: many })!;
  assert.ok(big.length <= 1900);
  assert.match(big, /Settled · 600 picks in 200 markets/, "the counts survive when the list is cut");
});
