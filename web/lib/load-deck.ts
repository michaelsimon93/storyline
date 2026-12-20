import { buildDeck, type DeckCard, type DeckLive, type FeedRow, type GameRow, type PickRow, type PlayerRow, type TeamRow } from "@/lib/deck";
import type { GameLiveRow, PlayerLiveRow } from "@/lib/live-stats";
import { payoutCents } from "@/lib/money";
import { loadProfile } from "@/lib/load-profile";
import { createClient } from "@/lib/supabase/server";

export interface LoadedDeck {
  /** The storyline day these cards belong to ("2026-12-07"); the seen set is keyed by it. */
  day: string;
  stakeCents: number;
  /** Prices older than this read "Price delayed" (app_config, the same limit place_pick enforces). */
  maxPriceAgeSeconds: number;
  /** The server's clock at load. The browser counts price age from it, not from its own clock. */
  loadedAt: number;
  /** What the user has picked on today's cards (own rows only, by RLS). */
  picksToday: number;
  /** What they'd collect if every pick hit, in cents (the settlement payout rule). */
  ifAllHitCents: number;
  cards: DeckCard[];
  /** Stats older than this read "Updated 9:42 PM". Null when the live_stats flag is off: no stats side, no Realtime channel. */
  liveStaleSeconds: number | null;
}

// Why exported: test/load-deck-columns.test.ts checks these against the SQL read-contract in
// supabase/tests/scenario_01_core.sql, so a column edit here can't drift from what that test proves exists (STO-161).
export const COLUMNS = {
  card_feed: "id, market_id, sort_key, subject, is_out, player_id, team_id, game_id, blurb, storyline_type, tip_off_at, lock_at, state, market_title, stat, strike, yes_ask_cents, no_ask_cents, prices_updated_at, result, market_status",
  players: "id, full_name, headshot_url, jersey_number",
  teams: "id, abbr, primary_color, secondary_color",
  games: "id, home_team_id, away_team_id",
  picks: "card_id, side, price_cents, stake_cents, status",
  game_live: "game_id, home_score, away_score, period_label, phase, clock, checked_at",
  player_live: "game_id, player_id, played, minutes, points, rebounds, assists, offensive_rebounds, blocks, fouls, fg_made, fg_attempted, threes_made, threes_attempted",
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

  // The balance read joins the first batch (STO-216): it's cached per request, so it's usually the page's own read.
  const [day, teams, config, profile, flags] = await Promise.all([
    db.rpc("storyline_today"),
    db.from("teams").select(COLUMNS.teams),
    db.from("app_config").select("key, value").in("key", ["pick_stake_cents", "max_price_age_seconds", "live_stats_stale_seconds"]),
    loadProfile(),
    // Why my_flags and not a hard-coded check: the live_stats flag turns the worker and the stats side off together (spec §4).
    // A failed flag read hides the stats side rather than breaking the page: Live cards then look as they did before v1.1.
    db.rpc("my_flags"),
  ]);
  const today = must(day, "storyline_today") as unknown as string;
  const settings = new Map(must(config, "app_config").map((r) => [r.key, Number(r.value)]));
  const stakeCents = settings.get("pick_stake_cents");
  const maxPriceAgeSeconds = settings.get("max_price_age_seconds");
  // No defaults in code (ADR-018): a missing setting is a broken deploy, so fail loudly.
  if (stakeCents === undefined || maxPriceAgeSeconds === undefined) throw new Error("app_config: pick_stake_cents or max_price_age_seconds is not readable");

  const balanceCents = profile?.balanceCents ?? 0;
  const liveOn = !flags.error && ((flags.data ?? []) as { key: string; enabled: boolean }[]).some((f) => f.key === "live_stats" && f.enabled);
  const liveStaleSeconds = liveOn ? settings.get("live_stats_stale_seconds") : undefined;
  if (liveOn && liveStaleSeconds === undefined) throw new Error("app_config: live_stats_stale_seconds is not readable");

  const feed = must(
    await db.from("card_feed").select(COLUMNS.card_feed).eq("slate_date", today).eq("placement", "core").order("sort_key"),
    "card_feed",
  ) as unknown as FeedRow[];

  const playerIds = [...new Set(feed.map((c) => c.player_id).filter((x): x is string => x !== null))];
  const gameIds = [...new Set(feed.map((c) => c.game_id))];
  const live = liveOn && gameIds.length > 0;
  const [players, games, picks, gameLive, playerLive] = await Promise.all([
    playerIds.length ? db.from("players").select(COLUMNS.players).in("id", playerIds) : { data: [], error: null },
    gameIds.length ? db.from("games").select(COLUMNS.games).in("id", gameIds) : { data: [], error: null },
    // Scoped to the signed-in user by RLS (read_own_picks); don't add a user filter, and don't widen that policy.
    feed.length ? db.from("picks").select(COLUMNS.picks).in("card_id", feed.map((c) => c.id)) : { data: [], error: null },
    live ? db.from("game_live").select(COLUMNS.game_live).in("game_id", gameIds) : { data: [], error: null },
    // Every player row for the slate's games, not only carded players: a game has ~26, and the card picks its own.
    live ? db.from("player_live").select(COLUMNS.player_live).in("game_id", gameIds) : { data: [], error: null },
  ]);
  const deckLive: DeckLive | undefined = liveOn
    ? { games: must(gameLive, "game_live") as GameLiveRow[], players: must(playerLive, "player_live") as PlayerLiveRow[], staleSeconds: liveStaleSeconds! }
    : undefined;
  const allPicks = must(picks, "picks") as PickRow[];
  // Voided picks stay in the list so a Void card knows it had one, but they are not today's picks.
  // One pick per card per user (a voided free trade can be reissued), so count each card once.
  const byCard = new Map(allPicks.filter((p) => p.status !== "void").map((p) => [p.card_id, p]));

  return {
    day: today,
    stakeCents,
    maxPriceAgeSeconds,
    loadedAt,
    picksToday: byCard.size,
    ifAllHitCents: [...byCard.values()].reduce((sum, p) => sum + payoutCents(p.price_cents, p.stake_cents), 0),
    cards: buildDeck(
      feed,
      must(players, "players") as PlayerRow[],
      must(teams, "teams") as TeamRow[],
      must(games, "games") as GameRow[],
      { nowMs: loadedAt, maxPriceAgeSeconds, picks: allPicks, funds: { balanceCents, stakeCents }, live: deckLive },
    ),
    liveStaleSeconds: liveOn ? liveStaleSeconds! : null,
  };
}
