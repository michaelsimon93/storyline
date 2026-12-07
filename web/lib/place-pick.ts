import type { CardFacts } from "@/lib/deck";
import type { Side } from "@/components/storyline/PickButtons";
import { createClient } from "@/lib/supabase/client";

// Why: place_pick raises plain-text errors ('card_not_open:locked', 'insufficient_funds'...). This is the one place
// they become something the card can act on, so the UI never matches message text itself (STO-17).
//   Locked / Ruled out / Paused / Price delayed are not failures to show as red text: the card just becomes that
//   state, by patching the facts the one state rule reads (resolveState), so wording stays in design.md §3.
//   price_moved can't happen: we send no max price in v1 (the server price wins, spec §4); it is v1.1 (STO-24).
export type PickResult =
  | { kind: "placed"; side: Side; priceCents: number; stakeCents: number }
  | { kind: "card"; facts: Partial<CardFacts> }
  | { kind: "no-funds" }
  | { kind: "already-picked" }
  | { kind: "failed"; reason: "network" | "session" | "other" };

export function mapPickError(message: string): PickResult {
  const [code, detail] = message.split(":");
  switch (code) {
    case "card_not_open":
      // out: ESPN Out or a market not trading (resolveState tells which from isOut). Anything else (locked, live, final_pending, settled) is past tip-off: a new card_feed state must be added here, or it will read as Locked.
      return { kind: "card", facts: { feedState: detail === "out" ? "out" : "locked" } };
    case "prices_stale":
    case "no_price":
      return { kind: "card", facts: { pricesUpdatedAt: null } };
    case "insufficient_funds":
      return { kind: "no-funds" };
    case "already_picked":
      return { kind: "already-picked" };
    case "not_authenticated":
      return { kind: "failed", reason: "session" };
    default:
      // card_not_found, card_not_today, no_wallet and anything unknown: we can't tell the user more than "try again".
      return { kind: "failed", reason: "other" };
  }
}

/** Tap → place_pick (an RPC, not a server action). Passes no max price: the server's price wins in v1. */
export async function placePick(cardId: string, side: Side): Promise<PickResult> {
  try {
    const { data, error } = await createClient().rpc("place_pick", { p_card_id: cardId, p_side: side });
    if (error) return mapPickError(error.message ?? "");
    const row = data as { side: Side; price_cents: number; stake_cents: number } | null;
    if (!row) return { kind: "failed", reason: "other" };
    return { kind: "placed", side: row.side, priceCents: row.price_cents, stakeCents: row.stake_cents };
  } catch {
    return { kind: "failed", reason: "network" };
  }
}
