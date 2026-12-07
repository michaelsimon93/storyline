import type { CardStory } from "@/components/storyline/StoryCard";
import { FALLBACK_TEAM_PRIMARY, FALLBACK_TEAM_SECONDARY } from "@/lib/brand-colors";

// Why: one pure function turns database rows into what the cards show, so the rules (stat labels, opponent,
// tip time in ET) live in one place and are testable without a database (STO-16). The page loads rows; the
// carousel only renders. The rows are the columns we read from card_feed, players, teams and games.
// Position is left off the card until players has a position column (Michael's call, Dec 7).

export interface FeedRow {
  id: string;
  sort_key: number;
  subject: "player" | "team" | "game";
  player_id: string | null;
  team_id: number | null;
  game_id: string;
  blurb: string;
  storyline_type: string;
  tip_off_at: string;
  is_out: boolean;
  state: "open" | "out" | "locked" | "live" | "settled" | "final_pending";
  market_title: string;
  stat: string | null;
  strike: number | null;
  yes_ask_cents: number | null;
  no_ask_cents: number | null;
  prices_updated_at: string | null;
}
export interface PlayerRow { id: string; full_name: string; headshot_url: string | null; jersey_number: string | null }
export interface TeamRow { id: number; abbr: string; primary_color: string | null; secondary_color: string | null }
export interface GameRow { id: string; home_team_id: number; away_team_id: number }

export interface DeckCard {
  id: string;
  story: CardStory;
  /** The state the card shows. Only the ones the feed can tell apart: STO-33 adds the rest (settled, picked...). */
  state: "open" | "price-delayed" | "ruled-out" | "paused" | "locked";
  prices: { yesCents: number; noCents: number } | null;
}

const STAT_LABEL: Record<string, string> = { points: "PTS", rebounds: "REB", assists: "AST", threes: "3PM" };

const HOOK: Record<string, string> = {
  hot_streak: "Hot streak",
  cold_streak: "Cold streak",
  revenge: "Revenge game",
  milestone: "Milestone",
  injury_opportunity: "Next man up",
  matchup: "Matchup",
  rivalry: "Rivalry",
  team_streak: "Team streak",
  clinch: "Clinch",
  news: "In the news",
  other: "Storyline",
};

/** "25+ PTS". A stat we don't know shows the market's own title rather than a wrong label. */
export function lineLabel(stat: string | null, strike: number | null, fallbackTitle: string): string {
  const label = stat ? STAT_LABEL[stat] : undefined;
  if (!label || strike === null) return fallbackTitle;
  return `${Number.isInteger(strike) ? strike : strike.toFixed(1)}+ ${label}`;
}

// Why: the server renders this, and Vercel runs in UTC, so the zone is fixed (design.md uses ET everywhere).
// A fixed zone also keeps server and client output identical, so hydration never mismatches.
export function tipoffLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function buildDeck(
  feed: FeedRow[],
  players: PlayerRow[],
  teams: TeamRow[],
  games: GameRow[],
): DeckCard[] {
  const playerById = new Map(players.map((p) => [p.id, p]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const gameById = new Map(games.map((g) => [g.id, g]));

  return [...feed]
    .sort((a, b) => a.sort_key - b.sort_key)
    .map((row) => {
      const game = gameById.get(row.game_id);
      const player = row.player_id ? playerById.get(row.player_id) : undefined;
      const team = teamById.get(row.team_id ?? game?.home_team_id ?? -1);
      const opponentId = game && row.team_id !== null ? (game.home_team_id === row.team_id ? game.away_team_id : game.home_team_id) : null;
      const opponent = opponentId !== null ? teamById.get(opponentId) : undefined;
      const tip = tipoffLabel(row.tip_off_at);
      const line = lineLabel(row.stat, row.strike, row.market_title);

      const story: CardStory = {
        hook: HOOK[row.storyline_type] ?? HOOK.other,
        playerName: player?.full_name ?? row.market_title,
        teamAbbr: team?.abbr ?? "",
        position: null,
        jerseyNumber: player?.jersey_number ?? null,
        headshotUrl: player?.headshot_url ?? null,
        primaryColor: team?.primary_color ?? FALLBACK_TEAM_PRIMARY,
        secondaryColor: team?.secondary_color ?? FALLBACK_TEAM_SECONDARY,
        lineLabel: line,
        matchup: opponent ? `vs ${opponent.abbr} · ${tip} ET` : `${tip} ET`,
        tipoffLabel: `${tip} ET`,
        blurb: row.blurb,
      };
      const hasPrices = row.yes_ask_cents !== null && row.no_ask_cents !== null;
      // A stale price (older than max_price_age_seconds) should also read as price-delayed. The setting is now
      // readable by the app (STO-41); the UI that uses it is STO-160. place_pick enforces it either way.
      // Why: card_feed's `out` covers ESPN Out (is_out) and a market that isn't trading; design §3 words them differently.
      // Settled, live and final_pending cards show Locked for now (STO-33).
      const state: DeckCard["state"] =
        row.state === "open" ? (hasPrices ? "open" : "price-delayed")
        : row.state === "out" ? (row.is_out ? "ruled-out" : "paused")
        : "locked";
      return {
        id: row.id,
        story,
        state,
        prices: hasPrices ? { yesCents: row.yes_ask_cents!, noCents: row.no_ask_cents! } : null,
      };
    });
}
