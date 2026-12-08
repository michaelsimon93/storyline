import { describe, expect, it } from "vitest";
import { buildMyPicks, netOf, pickKind, type MyPickCard, type MyPickRow } from "@/lib/my-picks";

const NOW = Date.parse("2026-12-07T23:00:00Z");
const LOCK = "2026-12-08T00:30:00Z"; // 7:30 PM ET, after NOW
const card = (over: Partial<MyPickCard> = {}): MyPickCard => ({
  id: "c1", market_id: "m1", player_id: "p1", team_id: 1, is_out: false, state: "open", lock_at: LOCK, market_title: "Jayson Tatum: 25+ points",
  stat: "points", strike: 25, result: null, market_status: "open", yes_ask_cents: 58, no_ask_cents: 44, ...over,
});
const pick = (over: Partial<MyPickRow> = {}): MyPickRow => ({
  id: "k1", card_id: "c1", market_id: "m1", side: "yes", price_cents: 58, stake_cents: 500, status: "open", payout_cents: null, credit_id: null,
  created_at: "2026-12-07T22:00:00Z", settled_at: null, ...over,
});
const players = [{ id: "p1", full_name: "Jayson Tatum", headshot_url: "https://a.espncdn.com/tatum.png" }];
const teams = [{ id: 1, primary_color: "#007A33", secondary_color: "#BA9653" }];

describe("pickKind (design.md §6 row statuses)", () => {
  it.each<[string, Partial<MyPickRow>, Partial<MyPickCard>, number, string]>([
    ["before the lock: upcoming", {}, {}, NOW, "upcoming"],
    ["after the lock: live, with no reload", {}, { state: "open" }, Date.parse(LOCK), "live"],
    ["ESPN lists him Out: ruled out, waiting on Kalshi", {}, { is_out: true, state: "out" }, NOW, "ruled-out"],
    ["game over, no result yet: result pending", {}, { state: "final_pending" }, NOW, "result-pending"],
    ["Kalshi has a result, settlement hasn't paid yet: still pending, never Won early", {}, { state: "settled", result: "yes" }, NOW, "result-pending"],
    ["the feed says the game started before the lock time: live", {}, { state: "live" }, NOW, "live"],
    ["Out, but Kalshi already has a result: result pending, not ruled out", {}, { is_out: true, state: "settled", result: "yes" }, NOW, "result-pending"],
    ["won", { status: "won" }, { state: "settled", result: "yes" }, NOW, "won"],
    ["lost", { status: "lost" }, { state: "settled", result: "no" }, NOW, "lost"],
    ["void after an Out: ruled out (refunded)", { status: "void" }, { is_out: true, state: "settled", result: "scalar" }, NOW, "ruled-out"],
    ["void without an Out: didn't play", { status: "void" }, { state: "settled", result: "scalar" }, NOW, "didnt-play"],
  ])("%s", (_name, p, c, now, kind) => {
    expect(pickKind(pick(p), card(c), now)).toBe(kind);
  });

  it("an Out player whose game ended still says $5 back, not Result pending", () => {
    expect(pickKind(pick(), card({ is_out: true, state: "final_pending" }), NOW)).toBe("ruled-out");
  });
});

describe("netOf: matches what settle_market moves in the ledger", () => {
  it("cash pick: won pays the payout minus the stake, lost is minus the stake, void nets zero, open counts nothing", () => {
    expect(netOf(pick({ status: "won", payout_cents: 862 }))).toBe(362);
    expect(netOf(pick({ status: "lost", payout_cents: 0 }))).toBe(-500);
    expect(netOf(pick({ status: "void", payout_cents: 500 }))).toBe(0);
    expect(netOf(pick())).toBe(0);
  });

  it("free trade: no cash was staked, so a win is its winnings and a loss or void is zero", () => {
    expect(netOf(pick({ status: "won", payout_cents: 362, credit_id: "cr" }))).toBe(362);
    expect(netOf(pick({ status: "lost", payout_cents: 0, credit_id: "cr" }))).toBe(0);
    expect(netOf(pick({ status: "void", payout_cents: 0, credit_id: "cr" }))).toBe(0);
  });
});

describe("buildMyPicks", () => {
  const cards = [card(), card({ id: "c2", market_id: "m2", lock_at: "2026-12-07T23:30:00Z" }), card({ id: "c3", market_id: "m3", state: "settled", result: "yes" }), card({ id: "c4", market_id: "m4", state: "settled", result: "scalar" }), card({ id: "c5", market_id: "m5", state: "settled", result: "no" })];
  const picks = [
    pick({ id: "open-late" }),
    pick({ id: "open-soon", card_id: "c2", market_id: "m2" }),
    pick({ id: "won", card_id: "c3", market_id: "m3", status: "won", payout_cents: 862, settled_at: "2026-12-06T05:00:00Z" }),
    pick({ id: "void", card_id: "c4", market_id: "m4", status: "void", payout_cents: 500, settled_at: "2026-12-06T06:00:00Z" }),
    pick({ id: "lost", card_id: "c5", market_id: "m5", status: "lost", payout_cents: 0, settled_at: "2026-12-05T05:00:00Z" }),
  ];
  const view = buildMyPicks(picks, cards, players, teams, NOW);

  it("Record counts wins and losses only: a void is excluded (spec §5)", () => {
    expect([view.won, view.lost]).toEqual([1, 1]);
  });

  it("Net total is settled picks only: open stakes aren't counted", () => {
    expect(view.netCents).toBe(362 - 500);
  });

  it("Volume is every stake, open and settled, voids included", () => {
    expect(view.volumeCents).toBe(5 * 500);
  });

  it("Tonight is open picks, soonest lock first; Settled is newest first", () => {
    expect(view.open.map((p) => p.id)).toEqual(["open-soon", "open-late"]);
    expect(view.settled.map((p) => p.id)).toEqual(["void", "won", "lost"]);
  });

  it("a row carries the player, line, team color and the upcoming time in ET", () => {
    expect(view.open[1]).toMatchObject({ playerName: "Jayson Tatum", lineLabel: "25+ PTS", teamColor: "#007A33", timeLabel: "7:30 PM", kind: "upcoming" });
  });

  it("a row carries the headshot and the team secondary for its disc", () => {
    expect(view.open[1]).toMatchObject({ headshotUrl: "https://a.espncdn.com/tatum.png", secondaryColor: "#BA9653" });
  });

  it("a live row shows its own side's price now", () => {
    const [live] = buildMyPicks([pick({ side: "no" })], [card()], players, teams, Date.parse(LOCK)).open;
    expect(live).toMatchObject({ kind: "live", nowCents: 44 });
  });
});
