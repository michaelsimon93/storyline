import type { FeedRow, GameRow, PlayerRow, TeamRow } from "@/lib/deck";
import { COLUMNS } from "@/lib/load-deck";
import type { MyPickRow } from "@/lib/my-picks";
import { createClient } from "@/lib/supabase/server";

export interface LoadedMyPicks {
  /** The server's clock at load: the screen's first render uses it, so server and browser agree on upcoming vs live. */
  loadedAt: number;
  picks: MyPickRow[];
  /** The deck's full card rows, so a pick's sheet shows the same story card as Stories (STO-251). */
  cards: FeedRow[];
  players: PlayerRow[];
  teams: TeamRow[];
  games: GameRow[];
  /** The same price-age limit as Stories, so the sheet's card reads Price delayed when Stories would. */
  maxPriceAgeSeconds: number;
}

// Why exported: test/load-deck-columns.test.ts checks these against the SQL read-contract in
// supabase/tests/scenario_01_core.sql, so a column edit here can't drift from what that test proves exists (STO-161).
// The card, player, team and game columns are the deck's (STO-251): tapping a pick opens its story card, built by the
// same buildDeck as Stories, so the two can't disagree.
export const MY_PICKS_COLUMNS = {
  picks: "id, card_id, market_id, side, price_cents, stake_cents, status, payout_cents, credit_id, created_at, settled_at",
  card_feed: COLUMNS.card_feed,
  players: COLUMNS.players,
  teams: COLUMNS.teams,
  games: COLUMNS.games,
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
  if (picks.length === 0) return { loadedAt, picks, cards: [], players: [], teams: [], games: [], maxPriceAgeSeconds: 0 };

  const cardIds = [...new Set(picks.map((p) => p.card_id))];
  const [cards, teams, config] = await Promise.all([
    db.from("card_feed").select(MY_PICKS_COLUMNS.card_feed).in("id", cardIds),
    db.from("teams").select(MY_PICKS_COLUMNS.teams),
    db.from("app_config").select("key, value").eq("key", "max_price_age_seconds"),
  ]);
  const cardRows = must(cards, "card_feed") as unknown as FeedRow[];
  const maxPriceAgeSeconds = Number(must(config, "app_config")[0]?.value);
  // No defaults in code (ADR-018): a missing setting is a broken deploy, so fail loudly, as Stories does.
  if (!Number.isFinite(maxPriceAgeSeconds)) throw new Error("app_config: max_price_age_seconds is not readable");
  const playerIds = [...new Set(cardRows.map((c) => c.player_id).filter((x): x is string => x !== null))];
  const gameIds = [...new Set(cardRows.map((c) => c.game_id))];
  const [players, games] = await Promise.all([
    playerIds.length ? db.from("players").select(MY_PICKS_COLUMNS.players).in("id", playerIds) : { data: [], error: null },
    gameIds.length ? db.from("games").select(MY_PICKS_COLUMNS.games).in("id", gameIds) : { data: [], error: null },
  ]);

  return {
    loadedAt,
    picks,
    cards: cardRows,
    players: must(players, "players") as PlayerRow[],
    teams: must(teams, "teams") as TeamRow[],
    games: must(games, "games") as GameRow[],
    maxPriceAgeSeconds,
  };
}
