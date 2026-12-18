import type { PickRowKind } from "@/components/storyline/PickRow";
import { formatGameDate, formatPickedAt } from "@/lib/day-format";
import type { DeckCard } from "@/lib/deck";
import { formatMoney, formatPct, formatSignedMoney, payoutCents } from "@/lib/money";
import { netOf, type MyPickRow } from "@/lib/my-picks";

// Why: one pure function decides what the pick sheet's header, tiles and "Picked…" line say (STO-251, design.md §6),
// so the rules are tested without rendering. The tiles read the pick row, never the card: settle_market wrote its
// payout with the ledger, so Return here is the same number My Picks adds up into its Return stat.
//   - Stake and Return never move; the middle tile names what happened to the money: Payout, Refund or Pays
//     (Michael, Dec 18: "Refund" for a void, since "Payout $5.00" reads like a win).
//   - Anything not settled reads Return "Pending" in --void; the live price is already on the card's buttons.

export type SheetTone = "default" | "win" | "loss" | "void";
export interface SheetTile { label: string; value: string; tone: SheetTone }

export interface PickSheetView {
  /** "PHI vs BOS", "SAC at LAL": the picked player's team first. */
  title: string;
  /** The game's date in ET, "Thu, Dec 18". */
  date: string;
  tiles: [SheetTile, SheetTile, SheetTile];
  /** "Picked YES at 58% · Thu, Dec 18 · 2:41 PM ET": the pick's own price and time. */
  pickedLine: string;
  /** Won and lost sheets get a soft halo behind the card; everything else stays neutral. */
  halo: "win" | "loss" | null;
}

const PENDING: SheetTile = { label: "Return", value: "Pending", tone: "void" };

export function pickSheetView(row: MyPickRow, kind: PickRowKind, card: DeckCard): PickSheetView {
  const { story } = card;
  const stake: SheetTile = { label: "Stake", value: formatMoney(row.stake_cents), tone: "default" };
  const net = netOf(row);
  const ret: SheetTile = { label: "Return", value: formatSignedMoney(net), tone: net > 0 ? "win" : net < 0 ? "loss" : "default" };
  const pays = payoutCents(row.price_cents, row.stake_cents);

  let tiles: PickSheetView["tiles"];
  switch (kind) {
    case "won": tiles = [stake, { label: "Payout", value: formatMoney(row.payout_cents ?? pays), tone: "default" }, ret]; break;
    case "lost": tiles = [stake, { label: "Payout", value: formatMoney(0), tone: "default" }, ret]; break;
    case "didnt-play": tiles = [stake, { label: "Refund", value: formatMoney(row.payout_cents ?? row.stake_cents), tone: "default" }, ret]; break;
    case "ruled-out":
      // Out before the game: the refund waits for Kalshi to void the market (spec §5), so both read Pending until then.
      tiles = row.status === "void"
        ? [stake, { label: "Refund", value: formatMoney(row.payout_cents ?? row.stake_cents), tone: "default" }, ret]
        : [stake, { label: "Refund", value: "Pending", tone: "void" }, PENDING];
      break;
    default: tiles = [stake, { label: "Pays", value: formatMoney(pays), tone: "default" }, PENDING];
  }

  return {
    title: story.matchup ? `${story.teamAbbr} ${story.matchup}`.trim() : story.playerName,
    date: formatGameDate(card.facts.lockAt),
    tiles,
    pickedLine: `Picked ${row.side.toUpperCase()} at ${formatPct(row.price_cents)} · ${formatPickedAt(row.created_at)}`,
    halo: kind === "won" ? "win" : kind === "lost" ? "loss" : null,
  };
}
