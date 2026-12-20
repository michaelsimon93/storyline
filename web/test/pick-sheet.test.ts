import { describe, expect, it } from "vitest";
import type { PickRowKind } from "@/components/storyline/PickRow";
import { buildDeck, type FeedRow } from "@/lib/deck";
import type { MyPickRow } from "@/lib/my-picks";
import { fitSheet, pickSheetView, SHEET_MIN_CARD_SCALE } from "@/lib/pick-sheet";

const feed: FeedRow = {
  id: "c1", market_id: "m1", sort_key: 1, subject: "player", player_id: "p1", team_id: 1, game_id: "g1", blurb: "Blurb", storyline_type: "hot_streak",
  tip_off_at: "2026-12-19T00:30:00Z", lock_at: "2026-12-19T00:30:00Z", is_out: false, state: "settled", market_title: "Joel Embiid: 25+ points",
  stat: "points", strike: 25, yes_ask_cents: 58, no_ask_cents: 44, prices_updated_at: "2026-12-18T23:00:00Z", result: "yes", market_status: "settled",
};
const [card] = buildDeck(
  [feed],
  [{ id: "p1", full_name: "Joel Embiid", headshot_url: null, jersey_number: "21" }],
  [{ id: 1, abbr: "PHI", primary_color: "#006BB6", secondary_color: "#ED174C" }, { id: 2, abbr: "BOS", primary_color: "#007A33", secondary_color: "#BA9653" }],
  [{ id: "g1", home_team_id: 1, away_team_id: 2 }],
  { nowMs: Date.parse("2026-12-19T05:00:00Z"), maxPriceAgeSeconds: 120, picks: [] },
);
const row = (over: Partial<MyPickRow> = {}): MyPickRow => ({
  id: "k1", card_id: "c1", market_id: "m1", side: "yes", price_cents: 58, stake_cents: 500, status: "open", payout_cents: null, credit_id: null,
  created_at: "2026-12-18T19:41:00Z", settled_at: null, ...over,
});
const tiles = (r: MyPickRow, kind: PickRowKind) => pickSheetView(r, kind, card).tiles.map((t) => `${t.label} ${t.value} ${t.tone}`);

describe("pickSheetView (STO-251, design.md §6)", () => {
  it("header: the picked player's team and matchup over the game's ET date", () => {
    const v = pickSheetView(row(), "upcoming", card);
    expect(v.title).toBe("PHI vs BOS");
    expect(v.date).toBe("Fri, Dec 18"); // 00:30Z on the 19th is 7:30 PM ET on the 18th
  });

  it("the picked line names the side, the pick's own price and when it was made, in ET", () => {
    expect(pickSheetView(row(), "won", card).pickedLine).toBe("Picked YES at 58% · Fri, Dec 18 · 2:41 PM ET");
  });

  it("won: Payout from the pick row, Return signed in --win", () => {
    expect(tiles(row({ status: "won", payout_cents: 862 }), "won")).toEqual(["Stake $5.00 default", "Payout $8.62 default", "Return +$3.62 win"]);
  });

  it("lost: Payout $0.00, Return negative in --loss", () => {
    expect(tiles(row({ status: "lost", payout_cents: 0 }), "lost")).toEqual(["Stake $5.00 default", "Payout $0.00 default", "Return −$5.00 loss"]);
  });

  it("a void reads Refund, and Return nets to zero", () => {
    const voided = row({ status: "void", payout_cents: 500 });
    expect(tiles(voided, "didnt-play")).toEqual(["Stake $5.00 default", "Refund $5.00 default", "Return $0.00 default"]);
    expect(tiles(voided, "ruled-out")).toEqual(["Stake $5.00 default", "Refund $5.00 default", "Return $0.00 default"]);
  });

  it("ruled out before Kalshi voids: Refund and Return both Pending", () => {
    expect(tiles(row(), "ruled-out")).toEqual(["Stake $5.00 default", "Refund Pending void", "Return Pending void"]);
  });

  it.each<PickRowKind>(["upcoming", "live", "result-pending"])("%s: Pays from the pick's price, Return Pending (no Now tile)", (kind) => {
    expect(tiles(row(), kind)).toEqual(["Stake $5.00 default", "Pays $8.62 default", "Return Pending void"]);
  });

  it("only won and lost get a halo", () => {
    const halo = (kind: PickRowKind) => pickSheetView(row(), kind, card).halo;
    expect([halo("won"), halo("lost"), halo("didnt-play"), halo("ruled-out"), halo("live"), halo("upcoming")]).toEqual(["win", "loss", null, null, null, null]);
  });
});

describe("fitSheet (STO-259: fit the pick sheet to what the browser shows)", () => {
  const base = { layoutBottom: 874, viewTop: 0, viewHeight: 874, naturalHeight: 730, cardHeight: 488 };
  it("leaves the sheet alone when everything fits", () => {
    expect(fitSheet(base)).toEqual({ bottom: 0, maxHeight: 862, cardScale: 1 });
  });
  it("lifts the sheet above a toolbar drawn over the page's bottom edge", () => {
    expect(fitSheet({ ...base, viewHeight: 804 }).bottom).toBe(70);
  });
  it("shrinks the card just enough for the receipt to fit the visible height", () => {
    const f = fitSheet({ ...base, viewTop: 0, viewHeight: 700 });
    expect(f.maxHeight).toBe(688);
    expect(f.cardScale).toBeCloseTo((488 - 42) / 488);
    expect(488 * (1 - f.cardScale)).toBeCloseTo(42);
  });
  it("stops shrinking at the floor and lets the sheet scroll instead", () => {
    expect(fitSheet({ ...base, viewHeight: 400 }).cardScale).toBe(SHEET_MIN_CARD_SCALE);
    expect(SHEET_MIN_CARD_SCALE).toBe(0.9);
  });
  it("never moves the sheet down", () => {
    expect(fitSheet({ ...base, layoutBottom: 800 }).bottom).toBe(0);
  });
});
