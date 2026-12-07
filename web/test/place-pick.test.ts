import { beforeEach, describe, expect, it, vi } from "vitest";
import { mapPickError, placePick } from "@/lib/place-pick";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));
beforeEach(() => rpc.mockReset());

// The messages are exactly what place_pick raises (supabase/migrations/20261114160000_market_ids.sql).
describe("mapPickError", () => {
  it.each([
    ["card_not_open:locked", { kind: "card", facts: { feedState: "locked" } }],
    ["card_not_open:live", { kind: "card", facts: { feedState: "locked" } }],
    ["card_not_open:final_pending", { kind: "card", facts: { feedState: "locked" } }],
    ["card_not_open:settled", { kind: "card", facts: { feedState: "locked" } }],
    ["card_not_open:out", { kind: "card", facts: { feedState: "out" } }],
    ["prices_stale", { kind: "card", facts: { pricesUpdatedAt: null } }],
    ["no_price", { kind: "card", facts: { pricesUpdatedAt: null } }],
    ["insufficient_funds", { kind: "no-funds" }],
    ["already_picked", { kind: "already-picked" }],
    ["not_authenticated", { kind: "failed", reason: "session" }],
    ["card_not_today", { kind: "failed", reason: "other" }],
    ["something we never heard of", { kind: "failed", reason: "other" }],
  ])("%s", (message, want) => {
    expect(mapPickError(message)).toEqual(want);
  });
});

describe("placePick", () => {
  it("sends no max price, so the server's price wins in v1", async () => {
    rpc.mockResolvedValue({ data: { side: "no", price_cents: 44, stake_cents: 500 }, error: null });
    expect(await placePick("c1", "no")).toEqual({ kind: "placed", side: "no", priceCents: 44, stakeCents: 500 });
    expect(rpc).toHaveBeenCalledWith("place_pick", { p_card_id: "c1", p_side: "no" });
  });
  it("a thrown request is a network failure, and an empty answer is not a placed pick", async () => {
    rpc.mockRejectedValueOnce(new Error("offline"));
    expect(await placePick("c1", "yes")).toEqual({ kind: "failed", reason: "network" });
    rpc.mockResolvedValueOnce({ data: null, error: null });
    expect(await placePick("c1", "yes")).toEqual({ kind: "failed", reason: "other" });
  });
});
