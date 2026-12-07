import { buildDeck, type DeckCard, type FeedRow, type GameRow, type PickRow, type PlayerRow, type TeamRow } from "@/lib/deck";
import { payoutCents } from "@/lib/money";
import { loadProfile } from "@/lib/load-profile";
import { createClient } from "@/lib/supabase/server";

export interface LoadedDeck {
  /** The storyline day these cards belong to ("2026-12-07"); the seen set is keyed by it. */
  day: string;
  stakeCents: number;
  /** The daily grant (app_config), shown on Out of funds as "Your next $10 unlocks tomorrow". Claiming it is STO-22. */
  claimCents: number;
  /** Prices older than this read "Price delayed" (app_config, the same limit place_pick enforces). */
  maxPriceAgeSeconds: number;
  /** The server's clock at load. The browser counts price age from it, not from its own clock. */
  loadedAt: number;
  /** What the user has picked on today's cards (own rows only, by RLS). */
  picksToday: number;
  /** What they'd collect if every pick hit, in cents (the settlement payout rule). */
  ifAllHitCents: number;
  cards: DeckCard[];
}

// Why exported: test/load-deck-columns.test.ts checks these against the SQL read-contract in
// supabase/tests/scenario_01_core.sql, so a column edit here can't drift from what that test proves exists (STO-161).
export const COLUMNS = {
  card_feed: "id, market_id, sort_key, subject, is_out, player_id, team_id, game_id, blurb, storyline_type, tip_off_at, lock_at, state, market_title, stat, strike, yes_ask_cents, no_ask_cents, prices_updated_at, result, market_status",
  players: "id, full_name, headshot_url, jersey_number",
  teams: "id, abbr, primary_color, secondary_color",
  games: "id, home_team_id, away_team_id",
  picks: "card_id, side, price_cents, stake_cents, status",
} as const;

// Why: card_feed has the card, its market and its state, but not the player's name, headshot, number or the
// team colors (STO-16 brief: don't widen card_feed here). RLS already lets signed-in users read players, teams and
// games, so the page reads them directly. Prices are as of this load; the browser keeps them live over Realtime (lib/live-prices.ts, STO-33).
// A database error throws (Next shows its error page) instead of passing as "no cards today".
export async function loadDeck(): Promise<LoadedDeck> {
  const db = await createClient();
  const loadedAt = Date.now();
  const must = <T,>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
    if (r.error) throw new Error(`${what}: ${r.error.message}`);
    return r.data as T;
  };

  const [day, teams, config] = await Promise.all([
    db.rpc("storyline_today"),
    db.from("teams").select(COLUMNS.teams),
    db.from("app_config").select("key, value").in("key", ["pick_stake_cents", "max_price_age_seconds", "daily_grant_cents"]),
  ]);
  const today = must(day, "storyline_today") as unknown as string;
  const settings = new Map(must(config, "app_config").map((r) => [r.key, Number(r.value)]));
  const stakeCents = settings.get("pick_stake_cents");
  const maxPriceAgeSeconds = settings.get("max_price_age_seconds");
  const claimCents = settings.get("daily_grant_cents");
  // No defaults in code (ADR-018): a missing setting is a broken deploy, so fail loudly.
  if (stakeCents === undefined || maxPriceAgeSeconds === undefined || claimCents === undefined) {
    throw new Error("app_config: pick_stake_cents, max_price_age_seconds or daily_grant_cents is not readable");
  }

  // Cached per request (STO-161), so this is the layout's read, not a second one.
  const balanceCents = (await loadProfile())?.balanceCents ?? 0;

  const feed = must(
    await db.from("card_feed").select(COLUMNS.card_feed).eq("slate_date", today).eq("placement", "core").order("sort_key"),
    "card_feed",
  ) as unknown as FeedRow[];

  const playerIds = [...new Set(feed.map((c) => c.player_id).filter((x): x is string => x !== null))];
  const gameIds = [...new Set(feed.map((c) => c.game_id))];
  const [players, games, picks] = await Promise.all([
    playerIds.length ? db.from("players").select(COLUMNS.players).in("id", playerIds) : { data: [], error: null },
    gameIds.length ? db.from("games").select(COLUMNS.games).in("id", gameIds) : { data: [], error: null },
    // Scoped to the signed-in user by RLS (read_own_picks); don't add a user filter, and don't widen that policy.
    feed.length ? db.from("picks").select(COLUMNS.picks).in("card_id", feed.map((c) => c.id)) : { data: [], error: null },
  ]);
  const allPicks = must(picks, "picks") as PickRow[];
  // Voided picks stay in the list so a Void card knows it had one, but they are not today's picks.
  // One pick per card per user (a voided free trade can be reissued), so count each card once.
  const byCard = new Map(allPicks.filter((p) => p.status !== "void").map((p) => [p.card_id, p]));

  return {
    day: today,
    stakeCents,
    claimCents,
    maxPriceAgeSeconds,
    loadedAt,
    picksToday: byCard.size,
    ifAllHitCents: [...byCard.values()].reduce((sum, p) => sum + payoutCents(p.price_cents, p.stake_cents), 0),
    cards: buildDeck(
      feed,
      must(players, "players") as PlayerRow[],
      must(teams, "teams") as TeamRow[],
      must(games, "games") as GameRow[],
      { nowMs: loadedAt, maxPriceAgeSeconds, picks: allPicks, funds: { balanceCents, stakeCents } },
    ),
  };
}
