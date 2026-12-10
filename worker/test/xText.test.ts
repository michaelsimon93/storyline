// The #testing account-review post (STO-75): one line per account, within Discord's limit, and an approve statement that can't be
// bent into anything else. Tier 4 glue with real branches (chunking, SQL building), so it is tested.

import { test } from "node:test";
import assert from "node:assert/strict";
import { approveStatement, accountLine, storyLine, xSummaryMessages } from "../src/lib/xText.js";
import type { XSummary, ReviewLine } from "../src/jobs/contextX.js";

const line = (o: Partial<ReviewLine> & { handle: string }): ReviewLine => ({ status: "unreviewed", isNew: true, storiesCiting: 1, sampleUrl: `https://x.com/${o.handle}/status/1`, sampleExcerpt: "Cade is out tonight", followers: null, ...o });
const summary = (accounts: ReviewLine[], o: Partial<XSummary> = {}): XSummary => ({
  slateDate: "2026-11-25", runId: 1, mode: "report_only", storiesKept: 3, dropped: [], postsKept: 4, postsOverCap: 0, signalsStored: 0, stories: [],
  spend: { costTicks: 1361488000, usdEstimate: 0.136, postsFetched: 24, searchCalls: 3 }, accounts, handleSearches: { handles: 9, calls: 1, failed: 0 }, followerFilter: { on: false, minFollowers: 5000 }, ...o,
});

test("approveStatement builds an update for valid handles only", () => {
  assert.equal(approveStatement(["shams", "a_b9"]), "update x_accounts set status = 'approved' where handle in ('shams', 'a_b9');");
  assert.match(approveStatement(["spam"], "rejected"), /status = 'rejected'/);
});

test("approveStatement refuses anything that isn't a handle, so a hostile post can't reach the SQL", () => {
  for (const bad of ["x'); drop table x_accounts; --", "Shams", "@shams", "a b", "", "a".repeat(16)]) assert.throws(() => approveStatement(["ok", bad]), /not an X handle/, bad);
  assert.throws(() => approveStatement([]), /no handles/);
});

test("an account line has the handle, profile link, follower count, how many stories cited it and one sample post", () => {
  const t = accountLine(line({ handle: "shams", storiesCiting: 2, followers: 2_345_678 }));
  assert.match(t, /@shams/); assert.match(t, /<https:\/\/x\.com\/shams>/); assert.match(t, /cited by 2 stories/); assert.match(t, /Cade is out tonight/);
  assert.match(t, /2\.3M followers/);
  assert.match(accountLine(line({ handle: "a", followers: 4321 })), /4,321 followers/);
  assert.match(accountLine(line({ handle: "a", followers: 45_600 })), /46k followers/);
  assert.match(accountLine(line({ handle: "a" })), /followers \?/);
  assert.match(accountLine(line({ handle: "a", followers: 999_700 })), /1\.0M followers/, "never 1000k");
  assert.match(accountLine(line({ handle: "a", storiesCiting: 1 })), /cited by 1 story/);
});

test("a sample post can't break the message: backticks and newlines are flattened, long text is clipped", () => {
  const t = accountLine(line({ handle: "a", sampleExcerpt: "line one\n`code` @everyone " + "x".repeat(400) }));
  assert.equal(t.split("\n").length, 2);
  assert.doesNotMatch(t.split("\n")[1]!, /`/);
  assert.ok(t.length < 400);
});

test("unreviewed accounts come first, then approved, then rejected; the approve statement lists only the unreviewed", () => {
  const m = xSummaryMessages(summary([line({ handle: "zed", status: "approved", isNew: false }), line({ handle: "bot", status: "rejected", isNew: false }), line({ handle: "new1" })])).join("\n");
  assert.ok(m!.indexOf("@new1") < m!.indexOf("@zed") && m!.indexOf("@zed") < m!.indexOf("@bot"));
  assert.match(m!, /handle in \('new1'\)/);
  assert.doesNotMatch(m!, /handle in \([^)]*zed/);
});

test("the header says report-only, the spend as an estimate, and what was dropped", () => {
  const [m] = xSummaryMessages(summary([line({ handle: "a" })], { dropped: [{ story: "Giannis and Embiid", reason: "player not on tonight's slate" }] }));
  assert.match(m!, /report only/); assert.match(m!, /about \$0\.14 \(estimate\)/); assert.match(m!, /Giannis and Embiid \(player not on tonight's slate\)/);
});

test("many accounts continue in more messages, each under Discord's 2000 characters, none cut mid-line", () => {
  const many = Array.from({ length: 60 }, (_, i) => line({ handle: `acct_${i}`, sampleExcerpt: "y".repeat(300) }));
  const ms = xSummaryMessages(summary(many));
  assert.ok(ms.length > 1);
  for (const m of ms) assert.ok(m.length <= 2000, `${m.length}`);
  assert.equal(ms.join("\n").match(/@acct_\d+/g)!.length, 60, "every account appears once");
});

test("no accounts: the post says so instead of an empty list", () => {
  assert.match(xSummaryMessages(summary([])).join("\n"), /No accounts this run/);
  assert.match(xSummaryMessages(summary([])).join("\n"), /No stories this run/);
});

const story = (o: Partial<XSummary["stories"][number]> = {}) => ({ subject: "Cade Cunningham", kind: "player", whyCare: "Listed questionable with a sore ankle", chatter: "high", chatterBasis: "12 posts", posts: 2, handles: ["shams", "wojespn"], ...o });

test("a proposed story shows our subject, why care, the chatter and which accounts it came from", () => {
  const t = storyLine(story());
  assert.match(t, /Cade Cunningham/); assert.match(t, /\(player\)/); assert.match(t, /Listed questionable/); assert.match(t, /chatter: high/); assert.match(t, /from @shams, @wojespn/);
  const all = xSummaryMessages(summary([line({ handle: "shams" })], { stories: [story()] }));
  assert.match(all[0]!, /Proposed stories \(1\)/);
});

test("Grok's story text can't break the post: flattened, clipped, and every message stays under 2000 characters", () => {
  const long = Array.from({ length: 30 }, (_, i) => story({ subject: `S${i} \`x\`\n` + "p".repeat(200), whyCare: "w".repeat(600), handles: Array.from({ length: 30 }, (_, j) => `acct_${j}`) }));
  const ms = xSummaryMessages(summary([line({ handle: "a" })], { stories: long }));
  for (const m of ms) assert.ok(m.length <= 2000, `${m.length}`);
  assert.equal(storyLine(story({ subject: "a\n`b`" })).split("\n").length, 3);
  assert.equal(ms.join("\n").match(/^• \*\*S\d+/gm)!.length, 30, "every story appears once");
});

// Attacks: the header isn't chunked and a dropped story's subject is Grok's text, unbounded. Five long subjects push the first
// message over Discord's 2000-character limit, so the whole account review post is rejected.
test("long dropped-story subjects still keep every message under Discord's 2000 characters", () => {
  const dropped = Array.from({ length: 5 }, (_, i) => ({ story: `Story ${i} ` + "about a player and another player ".repeat(15), reason: "player not on tonight's slate" }));
  for (const m of xSummaryMessages(summary([line({ handle: "a" })], { dropped }))) assert.ok(m.length <= 2000, `${m.length}`);
});

test("the header says how many approved accounts were searched and how the pulled accounts split, and flags a failed search", () => {
  const m = xSummaryMessages(summary([line({ handle: "shams", status: "approved", isNew: false }), line({ handle: "tout" }), line({ handle: "fan" })], { handleSearches: { handles: 12, calls: 2, failed: 1 } }))[0]!;
  assert.match(m, /Approved accounts searched: 12 in 2 searches \(1 failed\) · pulled from 1 approved, 2 to review/);
});

test("follower filter off: every account is listed with its count, and the header says the line is shown only", () => {
  const text = xSummaryMessages(summary([line({ handle: "big", followers: 90000 }), line({ handle: "small", followers: 40 })])).join("\n");
  assert.match(text, /@big/); assert.match(text, /@small/); assert.match(text, /Follower line: 5,000 · shown only/);
});

test("follower filter on: unapproved accounts under the line are only counted, unknown ones are listed apart, approved ones always show", () => {
  const accounts = [line({ handle: "big", followers: 90000 }), line({ handle: "small", followers: 40 }), line({ handle: "tiny", followers: 3 }),
    line({ handle: "mystery" }), line({ handle: "shams", status: "approved", followers: 12 })];
  const text = xSummaryMessages(summary(accounts, { followerFilter: { on: true, minFollowers: 5000 } })).join("\n");
  assert.match(text, /@big/); assert.match(text, /@shams/);
  assert.doesNotMatch(text, /@small|@tiny|'small'|'tiny'/, "under the line: not listed, not in the approve SQL");
  assert.match(text, /2 accounts under 5,000 followers left out/);
  assert.match(text, /Couldn't check followers \(1\)[^]*@mystery/);
  assert.match(text, /handle in \('big', 'mystery'\)/);
});
