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

/** Smallest the pick sheet's card may shrink to make the receipt fit before the sheet scrolls instead. */
export const SHEET_MIN_CARD_SCALE = 0.9;
/** Page left showing above the sheet, px. */
export const SHEET_TOP_GAP = 12;

export interface SheetFitInput {
  /** Where a `position: fixed; bottom: 0` box ends, in layout-viewport px. */
  layoutBottom: number;
  /** window.visualViewport offsetTop and height: the part of the page the browser actually shows. */
  viewTop: number;
  viewHeight: number;
  /** The sheet's full height with the card at full size. */
  naturalHeight: number;
  cardHeight: number;
}

/**
 * Fit the pick sheet to what's on screen (STO-259). iPhone browsers can show their bottom toolbar over the page while
 * `bottom: 0` still means the screen's bottom edge, so the sheet's last line sat behind the toolbar. Lift the sheet by
 * the covered strip, cap it to the visible height, and shrink the card (down to SHEET_MIN_CARD_SCALE, 90%: below that its 11px labels get too small) so the receipt
 * still fits; past that the sheet scrolls.
 */
export function fitSheet(i: SheetFitInput): { bottom: number; maxHeight: number; cardScale: number } {
  const bottom = Math.max(0, Math.round(i.layoutBottom - (i.viewTop + i.viewHeight)));
  const maxHeight = Math.floor(i.viewHeight - SHEET_TOP_GAP);
  const over = i.naturalHeight - maxHeight;
  const cardScale = over > 0 ? Math.max(SHEET_MIN_CARD_SCALE, (i.cardHeight - over) / i.cardHeight) : 1;
  return { bottom, maxHeight, cardScale };
}
