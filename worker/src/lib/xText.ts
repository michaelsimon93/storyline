// The #testing post for the X source (STO-75): what the run found, and one line per account it pulled from, so Michael can look
// each one up and reply approved or not. Each line shows the follower count Grok gave (STO-222, unverified, so Michael can check
// it). With the x_follower_filter flag on, unapproved accounts under the line are only counted, and ones with no count are listed
// apart. Pure, so it is unit-tested.

import type { XSummary, ReviewLine } from "../jobs/contextX.js";
import { underFollowerLine } from "../domain/xStories.js";

const MAX_CHARS = 1900;      // Discord rejects messages over 2000
const MAX_SAMPLE = 110;
const HANDLE = /^[a-z0-9_]{1,15}$/u;

/** The SQL that approves handles. Handles are checked against the same pattern the table enforces, so nothing else can reach the statement. */
export function approveStatement(handles: string[], status: "approved" | "rejected" = "approved"): string {
  const bad = handles.filter((h) => !HANDLE.test(h));
  if (bad.length) throw new Error(`not an X handle: ${bad.join(", ")}`);
  if (handles.length === 0) throw new Error("no handles to update");
  return `update x_accounts set status = '${status}' where handle in (${handles.map((h) => `'${h}'`).join(", ")});`;
}

const clean = (s: string) => s.replace(/[`\r\n]+/gu, " ").trim();
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
const money = (usd: number) => `$${usd.toFixed(2)}`;
const count = (n: number) => n.toLocaleString("en-US");
export const followersText = (n: number | null) =>
  n === null ? "followers ?" : `${n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 10_000 ? `${Math.round(n / 1000)}k` : count(n)} followers`;

export function accountLine(a: ReviewLine): string {
  const tag = a.status === "unreviewed" ? (a.isNew ? "NEW" : "unreviewed") : a.status;
  return `• \`@${a.handle}\` · ${tag} · <https://x.com/${a.handle}> · ${followersText(a.followers)} · cited by ${a.storiesCiting} ${a.storiesCiting === 1 ? "story" : "stories"}\n  "${clip(clean(a.sampleExcerpt), MAX_SAMPLE)}" <${a.sampleUrl}>`;
}

/** One proposed story: what it is about (our player, team or game), why care, the chatter, and which accounts it came from. */
export function storyLine(s: XSummary["stories"][number]): string {
  const from = s.handles.map((h) => `@${h}`).join(", ");
  return `• **${clip(clean(s.subject), 60)}** (${s.kind}) · chatter: ${clean(s.chatter)}\n  ${clip(clean(s.whyCare), 200)}\n  from ${clip(from, 120)}`;
}

export function xSummaryMessages(s: XSummary): string[] {
  const { on, minFollowers } = s.followerFilter;
  const mode = s.mode === "report_only" ? "**report only**: nothing here reaches a card" : "live";
  const drops = s.dropped.length ? `; dropped ${s.dropped.length} (${[...new Set(s.dropped.map((d) => d.reason))].join(", ")})` : "";
  const head = [
    `🐦 **X · slate ${s.slateDate}** · ${mode}`,
    `${s.storiesKept} stories kept${drops} · ${s.postsKept} posts${s.postsOverCap ? ` (${s.postsOverCap} over the cap, dropped)` : ""} · ${s.signalsStored} signals stored`,
    `Spend: about ${money(s.spend.usdEstimate)} (estimate) · ${s.spend.postsFetched} posts fetched · ${s.spend.searchCalls} searches`,
    `Approved accounts searched: ${s.handleSearches.handles} in ${s.handleSearches.calls} ${s.handleSearches.calls === 1 ? "search" : "searches"}${s.handleSearches.failed ? ` (${s.handleSearches.failed} failed)` : ""} · pulled from ${s.accounts.filter((a) => a.status === "approved").length} approved, ${s.accounts.filter((a) => a.status === "unreviewed").length} to review`,
    `Follower line: ${count(minFollowers)} · ${on ? "filtering: unapproved accounts under it, or with no count, store no signals" : "shown only (x_follower_filter is off)"}`,
    ...(s.dropped.length ? [`Dropped: ${s.dropped.slice(0, 5).map((d) => `${clip(clean(d.story), 60)} (${d.reason})`).join("; ")}${s.dropped.length > 5 ? `; …and ${s.dropped.length - 5} more` : ""}`] : []),
  ].join("\n");

  const order = { unreviewed: 0, approved: 1, rejected: 2 } as const;
  const filtered = (a: ReviewLine) => on && a.status === "unreviewed" && underFollowerLine(a.followers, minFollowers);
  const under = s.accounts.filter((a) => filtered(a) && a.followers !== null);
  const unknown = s.accounts.filter((a) => filtered(a) && a.followers === null);
  const sorted = s.accounts.filter((a) => !filtered(a)).sort((a, b) => order[a.status] - order[b.status] || b.storiesCiting - a.storiesCiting || a.handle.localeCompare(b.handle));
  const todo = [...sorted, ...unknown].filter((a) => a.status === "unreviewed").map((a) => a.handle);
  const foot = todo.length ? `To approve (edit the list first): \`${approveStatement(todo)}\`` : "";

  const msgs: string[] = [];
  let cur: string[] = [head, `**Proposed stories (${s.stories.length})**`];
  const flush = () => { if (cur.length) msgs.push(cur.join("\n")); cur = []; };
  for (const st of s.stories) {
    const line = storyLine(st);
    if ([...cur, line].join("\n").length > MAX_CHARS) flush();
    cur.push(line);
  }
  if (s.stories.length === 0) cur.push("No stories this run.");
  flush();
  cur = [`**Accounts pulled from (${sorted.length})**: reply approved or not for each`];
  for (const a of sorted) {
    const line = accountLine(a);
    if ([...cur, line].join("\n").length > MAX_CHARS) flush();
    cur.push(line);
  }
  if (sorted.length === 0) cur.push("No accounts this run.");
  if (under.length) cur.push(`${under.length} ${under.length === 1 ? "account" : "accounts"} under ${count(minFollowers)} followers left out`);
  if (unknown.length) {
    const sub = `**Couldn't check followers (${unknown.length})**: their posts store no signals until a count comes back or you approve them`;
    if ([...cur, sub].join("\n").length > MAX_CHARS) flush();
    cur.push(sub);
    for (const a of unknown) {
      const line = accountLine(a);
      if ([...cur, line].join("\n").length > MAX_CHARS) flush();
      cur.push(line);
    }
  }
  if (foot) { if ([...cur, foot].join("\n").length > MAX_CHARS) flush(); cur.push(clip(foot, MAX_CHARS)); }
  flush();
  return msgs;
}
