// The Discord pick feed's message and sender (STO-57).

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { pickFeedText, escapeMarkdown } from "../src/lib/pickFeedText.js";
import { picksWebhook } from "../src/lib/notify.js";

let restore = () => {};
afterEach(() => restore());

const pick = { displayName: "Simo", title: "Anthony Black: 25+ points", side: "yes" as const, priceCents: 62, stakeCents: 500, balanceAfterCents: 9550 };

test("a line reads as a prediction-market pick", () => {
  assert.equal(pickFeedText([pick]), "**Simo** picked **Yes** at 62% · Anthony Black: 25+ points · $5.00 → balance $95.50");
});

test("markdown in a display name can't restyle the line", () => {
  assert.equal(escapeMarkdown("__x__*y*`z`||s||"), "\\_\\_x\\_\\_\\*y\\*\\`z\\`\\|\\|s\\|\\|");
});

test("the sender posts only to DISCORD_PICKS_WEBHOOK_URL with mentions off; unset means no sender", async () => {
  const original = globalThis.fetch;
  const posts: { url: string; body: any }[] = [];
  globalThis.fetch = (async (input: any, init: any) => { posts.push({ url: String(input), body: JSON.parse(init.body) }); return new Response(null, { status: 204 }); }) as typeof fetch;
  restore = () => { globalThis.fetch = original; };

  assert.equal(picksWebhook({ DISCORD_TEST_WEBHOOK_URL: "https://discord.test/t" }, () => {}), null);
  const send = picksWebhook({ DISCORD_PICKS_WEBHOOK_URL: "https://discord.test/p", DISCORD_TEST_WEBHOOK_URL: "https://discord.test/t" }, () => {})!;
  assert.equal(await send("hi @everyone"), true);
  assert.deepEqual(posts.map((p) => p.url), ["https://discord.test/p"]);
  assert.deepEqual(posts[0]!.body.allowed_mentions, { parse: [] });
});
