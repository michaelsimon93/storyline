import type { MyPickCard, MyPickPlayer, MyPickRow, MyPickTeam } from "@/lib/my-picks";
import { createClient } from "@/lib/supabase/server";

export interface LoadedMyPicks {
  /** The server's clock at load: the screen's first render uses it, so server and browser agree on upcoming vs live. */
  loadedAt: number;
  picks: MyPickRow[];
  cards: MyPickCard[];
  players: MyPickPlayer[];
  teams: MyPickTeam[];
}

// Why exported: test/load-deck-columns.test.ts checks these against the SQL read-contract in
// supabase/tests/scenario_01_core.sql, so a column edit here can't drift from what that test proves exists (STO-161).
export const MY_PICKS_COLUMNS = {
  picks: "id, card_id, market_id, side, price_cents, stake_cents, status, payout_cents, credit_id, created_at, settled_at",
  card_feed: "id, market_id, player_id, team_id, is_out, state, lock_at, market_title, stat, strike, result, market_status, yes_ask_cents, no_ask_cents",
  players: "id, full_name, headshot_url",
  teams: "id, primary_color, secondary_color",
} as const;

// Why: every pick the user has made, all days (spec §7: today's first, then past). No cap in v1: one $5 pick per card
// and about ten cards a day keeps this small for months; a cap would be an app_config row (ADR-018) when it's needed.
// Picks are scoped to the signed-in user by RLS (read_own_picks), so there's no user filter here, and card_feed is
// read for those cards whatever their day. A database error throws instead of showing "No picks yet".
export async function loadMyPicks(): Promise<LoadedMyPicks> {
  const db = await createClient();
  const loadedAt = Date.now();
  const must = <T,>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`${what}: ${r.error.message}`);
    return r.data as T;
  };

  const picks = must(await db.from("picks").select(MY_PICKS_COLUMNS.picks).order("created_at", { ascending: false }), "picks") as unknown as MyPickRow[];
  if (picks.length === 0) return { loadedAt, picks, cards: [], players: [], teams: [] };

  const cardIds = [...new Set(picks.map((p) => p.card_id))];
  const [cards, teams] = await Promise.all([
    db.from("card_feed").select(MY_PICKS_COLUMNS.card_feed).in("id", cardIds),
    db.from("teams").select(MY_PICKS_COLUMNS.teams),
  ]);
  const cardRows = must(cards, "card_feed") as unknown as MyPickCard[];
  const playerIds = [...new Set(cardRows.map((c) => c.player_id).filter((x): x is string => x !== null))];
  const players = playerIds.length ? must(await db.from("players").select(MY_PICKS_COLUMNS.players).in("id", playerIds), "players") : [];

  return {
    loadedAt,
    picks,
    cards: cardRows,
    players: players as MyPickPlayer[],
    teams: must(teams, "teams") as MyPickTeam[],
  };
}
