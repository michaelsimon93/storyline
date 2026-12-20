import type { Side } from "@/components/storyline/PickButtons";
import { TRACK_COLOR } from "@/lib/brand-colors";
import { contrastRatio, parseHex } from "@/lib/team-contrast";

// Why: every rule the card's stats side shows (spec §4 "Live stats", design.md §3 "Live stats side") lives here as pure
// functions, so the story card and the My Picks cells (next PR) say the same thing and the rules test without a DOM.
// The rows are game_live and player_live as the worker writes them (ADR-029); ESPN's shape never reaches the app.

/** game_live as the app reads it. */
export interface GameLiveRow {
  game_id: string;
  home_score: number;
  away_score: number;
  period_label: string;
  phase: "live" | "break" | "final";
  /** ESPN's game clock as of the last poll ("6:20", "45.3"); null at breaks and once final (STO-264). */
  clock: string | null;
  checked_at: string;
}
/** player_live as the app reads it. */
export interface PlayerLiveRow {
  game_id: string;
  player_id: string;
  played: boolean;
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  offensive_rebounds: number;
  blocks: number;
  fouls: number;
  fg_made: number;
  fg_attempted: number;
  threes_made: number;
  threes_attempted: number;
}

/** The card stats the stats side knows. Anything else (a team market, a new stat) shows no stats side. */
export type LiveStat = "points" | "rebounds" | "assists" | "threes" | "pra";
const STATS: readonly string[] = ["points", "rebounds", "assists", "threes", "pra"];
export const isLiveStat = (s: string | null): s is LiveStat => s !== null && STATS.includes(s);

/** The stat label on the progress row, as on the line row ("18 OF 25 PTS"). */
export const LIVE_STAT_LABEL: Record<LiveStat, string> = { points: "PTS", rebounds: "REB", assists: "AST", threes: "3PM", pra: "PRA" };

/** The player's number for the card's stat. PRA is summed; threes is threes made. */
export function statValue(stat: LiveStat, p: PlayerLiveRow): number {
  switch (stat) {
    case "points": return p.points;
    case "rebounds": return p.rebounds;
    case "assists": return p.assists;
    case "threes": return p.threes_made;
    case "pra": return p.points + p.rebounds + p.assists;
  }
}

export interface BoxCell { label: string; value: string }

/** Four box stats picked per card stat (Michael, Dec 18): always MIN, plus PTS on any line that isn't points. */
export function boxStrip(stat: LiveStat, p: PlayerLiveRow): BoxCell[] {
  const c = (label: string, value: number | string): BoxCell => ({ label, value: String(value) });
  const min = c("MIN", p.minutes), pts = c("PTS", p.points), fg = c("FG", `${p.fg_made}-${p.fg_attempted}`);
  const threes = c("3PT", `${p.threes_made}-${p.threes_attempted}`);
  switch (stat) {
    case "points": return [min, fg, threes, c("AST", p.assists)];
    case "rebounds": return [min, pts, c("OREB", p.offensive_rebounds), c("BLK", p.blocks)];
    case "assists": return [min, pts, fg, c("REB", p.rebounds)];
    // Made-attempted, not attempts alone (Michael, Dec 20: "14 3PA" read oddly). It repeats the meter's made count.
    case "threes": return [min, pts, threes, fg];
    case "pra": return [min, pts, c("REB", p.rebounds), c("AST", p.assists)];
  }
}

/** The number a line needs: "25+" hits at 25. A half-point strike ("24.5") rounds up. */
export const needed = (strike: number) => Math.ceil(strike);

/**
 * The right side of the progress row. Short of the line: "7 to go" (YES or no pick), "2 to spare" (NO pick: how many
 * more he can get and still miss, so line − value − 1; Michael, Dec 18). Reached: nothing, the meter shows it.
 */
export function progressNote(value: number, strike: number, side: Side | null): string | null {
  const line = needed(strike);
  if (value >= line) return null;
  return side === "no" ? `${line - value - 1} to spare` : `${line - value} to go`;
}

/** Where the line sits on the meter's track, as a share of its width. */
export const LINE_AT = 0.72;

/** The knob's place on the track, 0–1. Once the line is reached it snaps to the end, however far over (Michael, Dec 18). */
export function meterPosition(value: number, strike: number): number {
  const line = needed(strike);
  if (value >= line) return 1;
  return Math.max(0, (value / line) * LINE_AT);
}

/** The zone past the line: green when the pick needs it, red when it must stay short, neutral with no pick. */
export const zoneToken = (side: Side | null) => (side === "yes" ? "var(--win)" : side === "no" ? "var(--loss)" : "var(--divider-idle)");

/** Pure: whether a team color reads as the zone's own hue (green on a YES pick, red on a NO pick). Muted colors never clash. */
export function clashesWithZone(hex: string, side: Side | null): boolean {
  if (side === null) return false;
  const [r, g, b] = parseHex(hex).map((x) => x / 255) as [number, number, number];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  const l = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (sat < 0.35) return false;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return side === "no" ? h < 20 || h > 335 : h >= 60 && h <= 170;
}

/**
 * The meter's fill (Michael, Dec 18): the team primary; the secondary if the primary is under 2:1 on the track or
 * clashes with the pick's zone; else --text-3. With no pick the zone is neutral, so only contrast decides.
 */
export function meterFill(primary: string, secondary: string, side: Side | null): string {
  const track = parseHex(TRACK_COLOR);
  const ok = (hex: string) => contrastRatio(parseHex(hex), track) >= 2 && !clashesWithZone(hex, side);
  return ok(primary) ? primary : ok(secondary) ? secondary : "var(--text-3)";
}

/** Older than the stale limit: the stats side says when it last heard ("Updated 9:42 PM") instead of looking current. */
export function isStale(checkedAt: string, nowMs: number, staleSeconds: number): boolean {
  return nowMs - Date.parse(checkedAt) > staleSeconds * 1000;
}

/** "9:42 PM", in ET like every time on the card. */
export function updatedLabel(checkedAt: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" }).format(new Date(checkedAt));
}

/** What the worker has written for a card's game and player. No game row means no stats yet: the card stays on its story. */
export interface LiveFacts {
  game: GameLiveRow;
  /** No row: ESPN hasn't listed him (spec §4 counts that as "Hasn't played yet"). */
  player: PlayerLiveRow | null;
}

export interface LiveTeam { abbr: string; score: number; primary: string }

/** The stats side, ready to render. Every rule above is applied here, so the component only lays it out. */
export interface LiveView {
  home: LiveTeam;
  away: LiveTeam;
  /** "Q3", "HALF", "END Q3", "OT", "FINAL". */
  periodLabel: string;
  /** The game clock under the period while the period is being played ("6:20"); null at breaks and on Final. */
  clock: string | null;
  phase: GameLiveRow["phase"];
  /** On Final, the side whose score is muted. Never set during a game: a lead isn't highlighted (Michael). */
  loser: "home" | "away" | null;
  statLabel: string;
  /** The number the line needs ("25" for 25+, "25" for 24.5). */
  line: number;
  value: number;
  /** played: ESPN has stats for him. not-yet: listed with none, or not listed. out: ESPN's Out status and no minutes. */
  playerStatus: "played" | "not-yet" | "out";
  /** "7 to go" / "2 to spare"; "Hasn't played yet" / "Not playing" in their place; null once the line is reached or on Final. */
  note: string | null;
  /** Knob position on the track, 0–1. */
  position: number;
  zone: string;
  fill: string;
  box: BoxCell[];
  /** "Updated 9:42 PM" when the worker hasn't checked in `live_stats_stale_seconds`; null while fresh or once final. */
  staleLabel: string | null;
}

const ZERO: Omit<PlayerLiveRow, "game_id" | "player_id" | "played"> = {
  minutes: 0, points: 0, rebounds: 0, assists: 0, offensive_rebounds: 0, blocks: 0, fouls: 0,
  fg_made: 0, fg_attempted: 0, threes_made: 0, threes_attempted: 0,
};

export interface LiveViewInput {
  facts: LiveFacts;
  stat: LiveStat;
  strike: number;
  /** ESPN's Out status on the card (card_feed.is_out). */
  isOut: boolean;
  /** The user's pick side, if any (a voided pick counts as none). */
  side: Side | null;
  home: { abbr: string; primary: string };
  away: { abbr: string; primary: string };
  /** The player's own team colors, for the meter fill. */
  playerColors: { primary: string; secondary: string };
}

export function liveView(i: LiveViewInput, nowMs: number, staleSeconds: number): LiveView {
  const { game, player } = i.facts;
  const final = game.phase === "final";
  const played = player?.played === true;
  // A player listed Out who checks in anyway has stats, and stats win: we never decide a result ourselves (spec §4).
  const playerStatus = played ? "played" : i.isOut ? "out" : "not-yet";
  const row = played ? player! : { ...ZERO, played: false, game_id: game.game_id, player_id: "" };
  const value = statValue(i.stat, row);
  const note =
    playerStatus === "out" ? "Not playing"
    : playerStatus === "not-yet" ? (final ? null : "Hasn't played yet")
    : final ? null
    : progressNote(value, i.strike, i.side);
  const loser = !final || game.home_score === game.away_score ? null : game.home_score < game.away_score ? "home" : "away";
  return {
    home: { ...i.home, score: game.home_score },
    away: { ...i.away, score: game.away_score },
    periodLabel: game.period_label,
    clock: game.phase === "live" ? game.clock ?? null : null,
    phase: game.phase,
    loser,
    statLabel: LIVE_STAT_LABEL[i.stat],
    line: needed(i.strike),
    value,
    playerStatus,
    note,
    position: meterPosition(value, i.strike),
    zone: zoneToken(i.side),
    fill: meterFill(i.playerColors.primary, i.playerColors.secondary, i.side),
    box: boxStrip(i.stat, row),
    staleLabel: !final && isStale(game.checked_at, nowMs, staleSeconds) ? `Updated ${updatedLabel(game.checked_at)}` : null,
  };
}
