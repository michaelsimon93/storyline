import type { CardPick, CardStory } from "@/components/storyline/StoryCard";
import type { Side } from "@/components/storyline/PickButtons";
import type { HookIcon } from "@/components/storyline/PlayerArt";
import { FALLBACK_TEAM_PRIMARY, FALLBACK_TEAM_SECONDARY } from "@/lib/brand-colors";

// Why: one pure function turns database rows into what the cards show, so the rules (stat labels, opponent,
// tip time in ET) live in one place and are testable without a database (STO-16). The page loads rows; the
// carousel only renders. The rows are the columns we read from card_feed, players, teams and games.
// Position is left off the card until players has a position column (Michael's call, Dec 7).

export interface FeedRow {
  id: string;
  market_id: string;
  sort_key: number;
  subject: "player" | "team" | "game";
  player_id: string | null;
  team_id: number | null;
  game_id: string;
  blurb: string;
  storyline_type: string;
  tip_off_at: string;
  /** The card's own lock time, else the game's tip-off (card_feed.lock_at). */
  lock_at: string;
  is_out: boolean;
  state: "open" | "out" | "locked" | "live" | "settled" | "final_pending";
  market_title: string;
  stat: string | null;
  strike: number | null;
  yes_ask_cents: number | null;
  no_ask_cents: number | null;
  prices_updated_at: string | null;
  result: "yes" | "no" | "scalar" | null;
  market_status: "open" | "paused" | "closed" | "settled";
}
/** The user's own pick on a card (RLS scopes picks to them). `void` rows are kept: a voided pick is how a Void card is told from "no pick". */
export interface PickRow { card_id: string; side: Side; price_cents: number; stake_cents: number; status: "open" | "won" | "lost" | "void" }
export interface PlayerRow { id: string; full_name: string; headshot_url: string | null; jersey_number: string | null }
export interface TeamRow { id: number; abbr: string; primary_color: string | null; secondary_color: string | null }
export interface GameRow { id: string; home_team_id: number; away_team_id: number }

/** Every state the deck can show. Live shows the label only; its stat row is v1.1 (STO-23). */
export type DeckState =
  | "open" | "picked" | "out-of-funds" | "price-delayed" | "ruled-out" | "paused" | "locked" | "live" | "final-pending" | "won" | "lost" | "void" | "final-no-pick";

/** What the state depends on. The server builds it from card_feed; the browser patches it from Realtime and re-resolves as time passes. */
export interface CardFacts {
  feedState: FeedRow["state"];
  lockAt: string;
  isOut: boolean;
  yesCents: number | null;
  noCents: number | null;
  pricesUpdatedAt: string | null;
  marketStatus: FeedRow["market_status"];
  result: FeedRow["result"];
  pick: PickRow | null;
}

export interface DeckCard {
  id: string;
  /** Realtime filters on this: the card's price lives on its market row. */
  marketId: string;
  story: CardStory;
  state: DeckState;
  prices: { yesCents: number; noCents: number } | null;
  pick: CardPick | null;
  /** Which way a settled market went; only set on Final, no pick. */
  hit: Side | null;
  facts: CardFacts;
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

/** Hooks with their own icon. The rest leave it unset and PlayerArt shows the bolt (STO-190). */
const HOOK_ICON: Partial<Record<string, HookIcon>> = { hot_streak: "flame" };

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

/**
 * The one place a card's state is decided (spec §4, design.md §3). Pure, so the browser can run it again as the
 * clock moves and as Realtime patches arrive, and get the same answer the server gave.
 * Why the age check lives here and not in SQL: card_feed can't know the browser's "now" (a price goes stale while
 * the page sits open), and place_pick enforces the same limit, so a stale screen can't place a pick (STO-41, STO-160).
 */
export function resolveState(
  f: CardFacts,
  nowMs: number,
  maxPriceAgeSeconds: number,
  funds?: Funds,
): { state: DeckState; hit: Side | null } {
  const none = { hit: null };
  // card_feed can't know the browser's "now": a card open at 6:59 must read Locked at 7:00 without a refresh.
  // place_pick rejects the pick either way (STO-33 ui-reviewer).
  if ((f.feedState === "open" || f.feedState === "out") && nowMs >= Date.parse(f.lockAt)) return { state: "locked", ...none };
  switch (f.feedState) {
    case "open": {
      // One pick per card and no undo, so a picked card never shows buttons again. A void row is a refunded pick that can be reissued.
      if (f.pick && f.pick.status !== "void") return { state: "picked", ...none };
      const age = f.pricesUpdatedAt === null ? Infinity : nowMs - Date.parse(f.pricesUpdatedAt);
      const fresh = f.yesCents !== null && f.noCents !== null && age <= maxPriceAgeSeconds * 1000;
      if (!fresh) return { state: "price-delayed", ...none };
      // Status beats balance: only a card that could take a pick says Out of funds. Unknown funds never block a pick; place_pick decides.
      if (funds && funds.balanceCents < funds.stakeCents) return { state: "out-of-funds", ...none };
      return { state: "open", ...none };
    }
    // card_feed's `out` covers an ESPN Out and a market that isn't trading; design §3 words them differently.
    case "out": return { state: f.isOut ? "ruled-out" : "paused", ...none };
    case "final_pending": return { state: "final-pending", ...none };
    case "settled": {
      if (f.pick) {
        // The settlement job writes pick.status; until it has run, Kalshi's result decides, by the same rule.
        const st = f.pick.status !== "open" ? f.pick.status : f.result === "scalar" ? "void" : f.result === f.pick.side ? "won" : f.result ? "lost" : "open";
        if (st === "won" || st === "lost" || st === "void") return { state: st, ...none };
        // No result yet and the pick still open: the settlement job hasn't run, so the card waits as Locked.
        return { state: "locked", ...none };
      }
      // A market that voided has no side to show ("Final · YES hit"), so a no-pick user sees Locked.
      if (f.result === "yes" || f.result === "no") return { state: "final-no-pick", hit: f.result };
      return { state: "locked", ...none };
    }
    // ESPN says the game is on: the line row reads "Live" (STO-197). The score and stat row are STO-23.
    case "live": return { state: "live", ...none };
    default: return { state: "locked", ...none };
  }
}

/** The user's main balance and the pick stake, in cents: what Out of funds is decided from. */
export interface Funds { balanceCents: number; stakeCents: number }

/** The parts of a card that change with the facts: its state, prices and pick. */
export function cardView(f: CardFacts, nowMs: number, maxPriceAgeSeconds: number, funds?: Funds): Pick<DeckCard, "state" | "prices" | "pick" | "hit"> {
  const { state, hit } = resolveState(f, nowMs, maxPriceAgeSeconds, funds);
  const hasPrices = f.yesCents !== null && f.noCents !== null;
  return {
    state,
    hit,
    prices: hasPrices ? { yesCents: f.yesCents!, noCents: f.noCents! } : null,
    // A void row only counts on a Void card; elsewhere it is a refunded pick that was reissued or never mattered.
    pick: f.pick && (f.pick.status !== "void" || state === "void") ? { side: f.pick.side, priceCents: f.pick.price_cents, stakeCents: f.pick.stake_cents } : null,
  };
}

export interface DeckContext {
  nowMs: number;
  maxPriceAgeSeconds: number;
  picks: PickRow[];
  /** Lets the server render Out of funds in the first paint, so the card doesn't flip after hydration. */
  funds?: Funds;
}

export function buildDeck(
  feed: FeedRow[],
  players: PlayerRow[],
  teams: TeamRow[],
  games: GameRow[],
  ctx: DeckContext,
): DeckCard[] {
  const playerById = new Map(players.map((p) => [p.id, p]));
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const gameById = new Map(games.map((g) => [g.id, g]));
  // A voided free trade can be reissued, so a card may have a void row and a live one: the live one is the pick.
  const pickByCard = new Map<string, PickRow>();
  for (const p of ctx.picks) {
    const have = pickByCard.get(p.card_id);
    if (!have || have.status === "void") pickByCard.set(p.card_id, p);
  }

  return [...feed]
    .sort((a, b) => a.sort_key - b.sort_key)
    .map((row) => {
      const game = gameById.get(row.game_id);
      const player = row.player_id ? playerById.get(row.player_id) : undefined;
      const team = teamById.get(row.team_id ?? game?.home_team_id ?? -1);
      const isHome = game && row.team_id !== null ? game.home_team_id === row.team_id : null;
      const opponentId = game && isHome !== null ? (isHome ? game.away_team_id : game.home_team_id) : null;
      const opponent = opponentId !== null ? teamById.get(opponentId) : undefined;
      const tip = tipoffLabel(row.tip_off_at);
      const line = lineLabel(row.stat, row.strike, row.market_title);

      const story: CardStory = {
        hook: HOOK[row.storyline_type] ?? HOOK.other,
        hookIcon: HOOK_ICON[row.storyline_type],
        playerName: player?.full_name ?? row.market_title,
        teamAbbr: team?.abbr ?? "",
        position: null,
        jerseyNumber: player?.jersey_number ?? null,
        headshotUrl: player?.headshot_url ?? null,
        primaryColor: team?.primary_color ?? FALLBACK_TEAM_PRIMARY,
        secondaryColor: team?.secondary_color ?? FALLBACK_TEAM_SECONDARY,
        lineLabel: line,
        // "vs" at home, "at" on the road: the standard box-score convention. The card adds the time, or Live / Final.
        matchup: opponent ? `${isHome ? "vs" : "at"} ${opponent.abbr}` : "",
        tipoff: `${tip} ET`,
        blurb: row.blurb,
      };
      const pickRow = pickByCard.get(row.id) ?? null;
      const facts: CardFacts = {
        feedState: row.state,
        lockAt: row.lock_at,
        isOut: row.is_out,
        yesCents: row.yes_ask_cents,
        noCents: row.no_ask_cents,
        pricesUpdatedAt: row.prices_updated_at,
        marketStatus: row.market_status,
        result: row.result,
        pick: pickRow,
      };
      return { id: row.id, marketId: row.market_id, story, facts, ...cardView(facts, ctx.nowMs, ctx.maxPriceAgeSeconds, ctx.funds) };
    });
}
