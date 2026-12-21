// Why: one pure place that turns leaderboard(category) rows into what the Leaders tab draws (podium, list, your row)
// and how each category's number reads, so the screen only renders. The ranking itself (the number, ties, who's
// listed) lives in SQL (STO-236, STO-267); nothing here re-sorts or re-ranks.
import { formatCompactMoney, formatMoney, formatSignedMoney } from "@/lib/money";

export const CATEGORIES = [
  { id: "return", label: "Return" },
  { id: "wins", label: "Wins" },
  { id: "volume", label: "Volume" },
] as const;
export type Category = (typeof CATEGORIES)[number]["id"];

/** One row of leaderboard(category): rank, display name and the category's number only. Other users' rows carry no gap. */
export interface LeaderRow {
  rank: number;
  display_name: string;
  /** Return in cents, a count of wins, or Volume in cents, by category. */
  value: number;
  is_me: boolean;
  /** Caller's row only: the nearest better rank, null at #1. */
  behind_rank: number | null;
  /** Caller's row only: how far behind that rank, in the category's unit. */
  behind_value: number | null;
}

export type Boards = Record<Category, LeaderRow[]>;

export interface Board {
  /** The first three rows, in rank order (fewer when fewer are listed). */
  podium: LeaderRow[];
  /** Everyone after the podium. */
  rest: LeaderRow[];
  /** The caller's own row, or null when they have no won or lost pick yet. */
  me: LeaderRow | null;
}

export function buildBoard(rows: LeaderRow[]): Board {
  return { podium: rows.slice(0, 3), rest: rows.slice(3), me: rows.find((r) => r.is_me) ?? null };
}

/** The podium's medal by rank, so a tie for #2 shows two silvers. Past #3 (a three-way tie above) there's none. */
export function medalOf(rank: number): "gold" | "silver" | "bronze" | null {
  return rank === 1 ? "gold" : rank === 2 ? "silver" : rank === 3 ? "bronze" : null;
}

/**
 * A category's number as the board shows it (design.md §4): Return signed like the Picks tab, Wins a bare count (the
 * tab says what it counts), Volume compact like the Picks tab's Volume.
 */
export function formatValue(category: Category, value: number): string {
  if (category === "return") return formatSignedMoney(value);
  if (category === "wins") return String(value);
  return formatCompactMoney(value);
}

/** The pinned row's gap to the next rank up: "$1.36 behind #13", "2 wins behind #3", "$45 behind #3". */
export function behindLine(category: Category, gap: number, rank: number): string {
  const amount = category === "return" ? formatMoney(gap) : category === "wins" ? `${gap} ${gap === 1 ? "win" : "wins"}` : formatCompactMoney(gap);
  return `${amount} behind #${rank}`;
}

export const LEADERBOARD_COLUMNS = "rank, display_name, value, is_me, behind_rank, behind_value" as const;
