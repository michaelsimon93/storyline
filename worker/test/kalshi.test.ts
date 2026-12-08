// Kalshi request spacing (STO-212). Its own file: the interval is module state, and node --test runs each file in its
// own process, so "not loaded yet" can be tested here before anything sets it.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import * as kalshi from "../src/sources/kalshi.js";
import { installFetch, json } from "./helpers/mockFetch.js";

let restore = () => {};
afterEach(() => restore());

test("calling Kalshi before the interval is loaded fails loudly, without a request", async () => {
  const m = installFetch(() => json({ markets: [], cursor: "" }));
  restore = m.restore;
  await assert.rejects(kalshi.listMarkets("KXNBAPTS"), /useKalshiConfig/);
  assert.equal(m.calls.length, 0);
});

test("an invalid interval is refused", () => {
  assert.throws(() => kalshi.setRequestIntervalMs(-1), />= 0/);
  assert.throws(() => kalshi.setRequestIntervalMs(1.5), />= 0/);
});

test("requests are spaced by the configured interval, across listMarkets and getMarkets", async () => {
  const m = installFetch(() => json({ markets: [], cursor: "" }));
  restore = m.restore;
  kalshi.setRequestIntervalMs(150);
  const start = Date.now();
  await kalshi.listMarkets("KXNBAPTS");
  await kalshi.getMarkets(["T1"]);
  await kalshi.listMarkets("KXNBAREB");
  // Three requests, two gaps. The first may go at once (nothing came before it in this process).
  assert.ok(Date.now() - start >= 300, `expected >= 300 ms, took ${Date.now() - start} ms`);
  assert.equal(m.calls.length, 3);
});

test("calls that arrive together (two jobs at once) are still spaced, not released together", async () => {
  const m = installFetch(() => json({ markets: [], cursor: "" }));
  restore = m.restore;
  kalshi.setRequestIntervalMs(150);
  await new Promise((r) => setTimeout(r, 200));   // let the previous test's last slot pass
  const start = Date.now();
  await Promise.all([kalshi.listMarkets("A"), kalshi.listMarkets("B"), kalshi.getMarkets(["T1"])]);
  assert.ok(Date.now() - start >= 300, `expected >= 300 ms, took ${Date.now() - start} ms`);
  assert.equal(m.calls.length, 3);
});
