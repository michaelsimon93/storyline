// Why: one pure place that turns leaderboard_return() rows into what the Leaders tab draws (podium, list, your row),
// so the screen only renders. The ranking itself (Return, ties, who's listed) lives in SQL (STO-236); nothing here
// re-sorts or re-ranks.

/** One row of leaderboard_return(): rank, display name and Return only. Other users' rows carry no gap. */
export interface LeaderRow {
  rank: number;
  display_name: string;
  return_cents: number;
  is_me: boolean;
  /** Caller's row only: the nearest better rank, null at #1. */
  behind_rank: number | null;
  /** Caller's row only: how far behind that rank, in cents. */
  behind_cents: number | null;
}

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

export const LEADERBOARD_COLUMNS = "rank, display_name, return_cents, is_me, behind_rank, behind_cents" as const;
