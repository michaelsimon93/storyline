import type { PickRowKind } from "@/components/storyline/PickRow";
import type { Side } from "@/components/storyline/PickButtons";
import { FALLBACK_TEAM_PRIMARY, FALLBACK_TEAM_SECONDARY } from "@/lib/brand-colors";
import { lineLabel, tipoffLabel, type FeedRow } from "@/lib/deck";

// Why: one pure function turns the user's pick rows into what My Picks shows (design.md §6, spec §7), so the row
// statuses, the Record and the Net total are decided in one testable place. The page loads rows; the screen renders.
// Money comes from the pick rows settle_market writes in the same transaction as its ledger entries, so the
// Net total matches the ledger (ADR-006) without reading it.

/** The user's own pick (RLS scopes picks to them). */
export interface MyPickRow {
  id: string;
  card_id: string;
  market_id: string;
  side: Side;
  price_cents: number;
  stake_cents: number;
  status: "open" | "won" | "lost" | "void";
  /** Set by settle_market: the cash paid back (a won pick's payout, a voided cash pick's refund). Free-trade wins hold winnings only. */
  payout_cents: number | null;
  /** Set when a free credit funded the pick: no cash stake was taken. */
  credit_id: string | null;
  created_at: string;
  settled_at: string | null;
}

/** The card_feed columns a pick row needs: its line, its state and who it's about. */
export type MyPickCard = Pick<FeedRow, "id" | "market_id" | "player_id" | "team_id" | "is_out" | "state" | "lock_at" | "market_title" | "stat" | "strike" | "result" | "market_status" | "yes_ask_cents" | "no_ask_cents">;
export interface MyPickPlayer { id: string; full_name: string; headshot_url: string | null }
export interface MyPickTeam { id: number; primary_color: string | null; secondary_color: string | null }

export interface MyPickItem {
  id: string;
  /** The card this pick is on: tapping the row opens that card's sheet (STO-251). */
  cardId: string;
  marketId: string;
  kind: PickRowKind;
  playerName: string;
  lineLabel: string;
  side: Side;
  priceCents: number;
  stakeCents: number;
  teamColor: string;
  /** The headshot disc's fill behind the image, and the initials' color when there's no image. */
  secondaryColor: string;
  /** ESPN headshot; null shows the initials disc. */
  headshotUrl: string | null;
  /** Upcoming: the lock time in ET ("7:30 PM"). */
  timeLabel?: string;
  /** Ruled out: the market voided and the stake is back. */
  refunded?: boolean;
  /** Live: the picked side's price now, cents. */
  nowCents?: number;
  /** Open only: when the pick locks, so the screen can move it from upcoming to live without a reload. */
  lockAt?: string;
}

export interface MyPicks {
  won: number;
  lost: number;
  /** Settled picks only: what came back minus the cash staked. Voids net to zero. Open stakes are not counted. */
  netCents: number;
  /** Every pick's stake, open and settled, voids and free credits included: how much the user has put into picks. */
  volumeCents: number;
  /** Tonight: picks not settled yet, soonest lock first. */
  open: MyPickItem[];
  /** Settled: newest first. */
  settled: MyPickItem[];
}

/**
 * A row's status. Settled picks read their own status (settle_market wrote it with the money). An open pick reads its
 * card: before the lock it's upcoming, a ruled-out player's pick waits for Kalshi (we never void picks ourselves,
 * spec §5), a finished game waits for the result, and anything else after the lock is live.
 * A void is "Ruled out · Refunded" when ESPN had listed the player Out, else "Didn't play" (STO-19 design comments).
 */
export function pickKind(pick: Pick<MyPickRow, "status">, card: Pick<MyPickCard, "is_out" | "state" | "lock_at"> | undefined, nowMs: number): PickRowKind {
  switch (pick.status) {
    case "won": return "won";
    case "lost": return "lost";
    case "void": return card?.is_out ? "ruled-out" : "didnt-play";
  }
  if (!card) return "result-pending";
  // Kalshi has a result but the pick isn't paid yet: the next settlement run (every minute) pays it.
  if (card.state === "settled") return "result-pending";
  // Out before the game ends too: "$5 back when the game settles" says more than "Result pending".
  if (card.is_out) return "ruled-out";
  if (card.state === "final_pending") return "result-pending";
  // The feed knows a game started early (ESPN says in progress before the lock time); the clock covers the rest.
  if (card.state === "locked" || card.state === "live") return "live";
  if (nowMs < Date.parse(card.lock_at)) return "upcoming";
  return "live";
}

/** Cash back minus cash staked for one settled pick. A free trade staked no cash and its win holds winnings only. */
export function netOf(p: Pick<MyPickRow, "status" | "payout_cents" | "stake_cents" | "credit_id">): number {
  if (p.status === "open") return 0;
  return (p.payout_cents ?? 0) - (p.credit_id ? 0 : p.stake_cents);
}

function nowOf(side: Side, card: Pick<MyPickCard, "yes_ask_cents" | "no_ask_cents">): { nowCents?: number } {
  const c = side === "yes" ? card.yes_ask_cents : card.no_ask_cents;
  return c === null ? {} : { nowCents: c };
}

export function buildMyPicks(
  picks: MyPickRow[],
  cards: MyPickCard[],
  players: MyPickPlayer[],
  teams: MyPickTeam[],
  nowMs: number,
): MyPicks {
  const cardById = new Map(cards.map((c) => [c.id, c]));
  const playerById = new Map(players.map((p) => [p.id, p]));
  const teamById = new Map(teams.map((t) => [t.id, t]));

  const item = (p: MyPickRow): MyPickItem => {
    const card = cardById.get(p.card_id);
    const kind = pickKind(p, card, nowMs);
    const player = card?.player_id ? playerById.get(card.player_id) : undefined;
    const team = card?.team_id != null ? teamById.get(card.team_id) : undefined;
    return {
      id: p.id,
      cardId: p.card_id,
      marketId: p.market_id,
      kind,
      playerName: player?.full_name ?? card?.market_title ?? "Pick",
      lineLabel: card ? lineLabel(card.stat, card.strike, card.market_title) : "",
      side: p.side,
      priceCents: p.price_cents,
      stakeCents: p.stake_cents,
      teamColor: team?.primary_color ?? FALLBACK_TEAM_PRIMARY,
      secondaryColor: team?.secondary_color ?? FALLBACK_TEAM_SECONDARY,
      headshotUrl: player?.headshot_url ?? null,
      ...(kind === "upcoming" && card ? { timeLabel: tipoffLabel(card.lock_at) } : {}),
      ...(kind === "live" && card ? nowOf(p.side, card) : {}),
      ...(kind === "ruled-out" ? { refunded: p.status === "void" } : {}),
      ...(p.status === "open" && card ? { lockAt: card.lock_at } : {}),
    };
  };

  const openRows = picks.filter((p) => p.status === "open");
  const settledRows = picks.filter((p) => p.status !== "open");
  const lockOf = (p: MyPickRow) => Date.parse(cardById.get(p.card_id)?.lock_at ?? p.created_at);
  return {
    won: settledRows.filter((p) => p.status === "won").length,
    lost: settledRows.filter((p) => p.status === "lost").length,
    netCents: settledRows.reduce((sum, p) => sum + netOf(p), 0),
    volumeCents: picks.reduce((sum, p) => sum + p.stake_cents, 0),
    open: [...openRows].sort((a, b) => lockOf(a) - lockOf(b)).map(item),
    settled: [...settledRows].sort((a, b) => Date.parse(b.settled_at ?? b.created_at) - Date.parse(a.settled_at ?? a.created_at)).map(item),
  };
}
