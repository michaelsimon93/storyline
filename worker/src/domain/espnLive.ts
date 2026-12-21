// Pure parser for ESPN's game summary during and after a game (STO-23, spec §4 "Live stats", ADR-029). Takes the raw
// JSON and returns our shape, so ESPN's field names never leave the worker (ADR-021). Throws when the shape isn't what
// we recorded (OKC @ CHA, Dec 18 2026: live in Q3 and final), so a breaking change fails loudly. No network, no clock.
//
// Things the recording showed that aren't obvious:
// - Stats are read by key name, not position, so a reordered column can't put points under rebounds.
// - A player who hasn't checked in yet reads didNotPlay: true with no stats, mid-game (Barnhizer was "DNP" in Q3 and
//   played a minute by the final). So didNotPlay alone never means "scratched"; the card asks ESPN's Out status for that.
// - athlete.active means "on the court right now", not "on the roster": it isn't read.
// - The final summary has no period or clock; the period label comes from the status name.
// - displayClock is only kept while the period is being played: at a break it still shows the last value ("0.0").
// - Mid-game ESPN sometimes shows a player's minutes as "-" or "--" while the rest of his row is real counts (prod,
//   Dec 19-20 2026, STO-269). That reads as 0 minutes; only minutes gets this pass, every other stat stays strict.

type Obj = Record<string, unknown>;

function obj(v: unknown, what: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new Error(`ESPN summary: ${what} is not an object`);
  return v as Obj;
}
function arr(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) throw new Error(`ESPN summary missing ${what}`);
  return v;
}
function str(v: unknown, what: string): string {
  if (typeof v === "number" && Number.isSafeInteger(v)) return String(v);
  if (typeof v !== "string" || v === "") throw new Error(`ESPN summary missing ${what}`);
  return v;
}
function int(v: unknown, what: string): number {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0) throw new Error(`ESPN summary: ${what} is not a count (${String(v)})`);
  return n;
}
/** Minutes. ESPN's "-" / "--" (seen live, not on finals) is treated as 0; unverified that it means "none yet" (STO-269). */
function minutesOf(v: unknown): number {
  return v === "-" || v === "--" ? 0 : int(v, "minutes");
}
/** "7-11" → [7, 11]. */
function madeOf(v: unknown, what: string): [number, number] {
  const m = /^(\d+)-(\d+)$/.exec(String(v));
  if (!m) throw new Error(`ESPN summary: ${what} is not made-attempted (${String(v)})`);
  return [Number(m[1]), Number(m[2])];
}

export type LivePhase = "pre" | "live" | "break" | "final";

export interface LivePlayer {
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  offensiveRebounds: number;
  blocks: number;
  fouls: number;
  fgMade: number;
  fgAttempted: number;
  threesMade: number;
  threesAttempted: number;
}

export interface LiveSummary {
  phase: LivePhase;
  /** What the scoreboard's center shows under LIVE: "Q3", "HALF", "END Q3", "OT", "2OT", "END OT"; "FINAL" once over. */
  periodLabel: string;
  /** The period number ESPN gives (1–4, 5 = OT); null when ESPN gives none (final). "pre" = not started: never written. */
  period: number | null;
  /** ESPN's game clock ("6:20", "45.3") while live; null at breaks, final, or when ESPN sends none or an odd value. */
  clock: string | null;
  home: { espnTeamId: string; score: number };
  away: { espnTeamId: string; score: number };
  /** Keyed by ESPN athlete id. A player with no stats yet (hasn't checked in, or didn't play) is null. */
  players: Map<string, LivePlayer | null>;
}

/** Q1–Q4, then OT, 2OT, 3OT… (period 5 is the first overtime). */
export function periodName(period: number): string {
  if (period <= 4) return `Q${period}`;
  return period === 5 ? "OT" : `${period - 4}OT`;
}

/** The scoreboard label and phase from ESPN's status name and period. Unknown names read as live, labelled by period. */
export function periodLabel(statusName: string, period: number | null): { phase: LivePhase; label: string } {
  if (statusName === "STATUS_FINAL") return { phase: "final", label: "FINAL" };
  // The summary can lag the scoreboard by a minute at tip-off (qa, PR 152): still scheduled, period 0. Not live yet.
  if (statusName === "STATUS_SCHEDULED" || period === 0) return { phase: "pre", label: "" };
  if (period === null) throw new Error(`ESPN summary: no period for status ${statusName}`);
  if (statusName === "STATUS_HALFTIME") return { phase: "break", label: "HALF" };
  if (statusName === "STATUS_END_PERIOD") return { phase: "break", label: `END ${periodName(period)}` };
  return { phase: "live", label: periodName(period) };
}

const KEYS = {
  minutes: "minutes", points: "points", rebounds: "rebounds", assists: "assists",
  offensiveRebounds: "offensiveRebounds", blocks: "blocks", fouls: "fouls",
  fg: "fieldGoalsMade-fieldGoalsAttempted", threes: "threePointFieldGoalsMade-threePointFieldGoalsAttempted",
} as const;

/** "6:20", "12:00", "45.3", "9": the shapes ESPN's displayClock takes. Same rule as game_live.clock's check. */
const CLOCK = /^\d{1,2}(:\d{2}|\.\d)?$/;

export function parseLiveSummary(raw: unknown): LiveSummary {
  const data = obj(raw, "summary");
  const comp = obj(arr(obj(data.header, "header").competitions, "header.competitions")[0], "competition");
  const status = obj(comp.status, "status");
  const name = str(obj(status.type, "status.type").name, "status name");
  const period = status.period === undefined ? null : int(status.period, "period");
  const { phase, label } = periodLabel(name, period);
  const shownPeriod = phase === "pre" ? null : period;
  // Tolerant on purpose: a missing or odd clock hides the clock, it doesn't stop the score and stats from being written.
  const clock = phase === "live" && typeof status.displayClock === "string" && CLOCK.test(status.displayClock) ? status.displayClock : null;

  const side = (s: "home" | "away") => {
    const c = obj(arr(comp.competitors, "competitors").find((x) => (x as Obj)?.homeAway === s), `${s} competitor`);
    return { espnTeamId: str(obj(c.team, `${s} team`).id, `${s} team id`), score: int(c.score, `${s} score`) };
  };

  const players = new Map<string, LivePlayer | null>();
  // No boxscore yet (just after tip-off) is a normal answer: the game gets a score row and no players.
  const teams = obj(data.boxscore ?? {}, "boxscore").players;
  for (const t of (teams === undefined ? [] : arr(teams, "boxscore.players"))) {
    const block = obj(arr(obj(t, "boxscore team").statistics, "team statistics")[0], "team statistics");
    const keys = arr(block.keys, "stat keys").map((k) => str(k, "stat key"));
    const at = (k: string) => {
      const i = keys.indexOf(k);
      if (i < 0) throw new Error(`ESPN summary: no ${k} column`);
      return i;
    };
    const idx = { minutes: at(KEYS.minutes), points: at(KEYS.points), rebounds: at(KEYS.rebounds), assists: at(KEYS.assists),
      offensiveRebounds: at(KEYS.offensiveRebounds), blocks: at(KEYS.blocks), fouls: at(KEYS.fouls), fg: at(KEYS.fg), threes: at(KEYS.threes) };
    for (const a of arr(block.athletes, "athletes")) {
      const row = obj(a, "athlete row");
      const id = str(obj(row.athlete, "athlete").id, "athlete id");
      if (players.has(id)) throw new Error(`ESPN summary lists athlete ${id} twice`);
      const stats = arr(row.stats ?? [], "athlete stats");
      if (!stats.length) { players.set(id, null); continue; }
      const [fgMade, fgAttempted] = madeOf(stats[idx.fg], "FG");
      const [threesMade, threesAttempted] = madeOf(stats[idx.threes], "3PT");
      players.set(id, {
        minutes: minutesOf(stats[idx.minutes]), points: int(stats[idx.points], "points"),
        rebounds: int(stats[idx.rebounds], "rebounds"), assists: int(stats[idx.assists], "assists"),
        offensiveRebounds: int(stats[idx.offensiveRebounds], "offensive rebounds"), blocks: int(stats[idx.blocks], "blocks"),
        fouls: int(stats[idx.fouls], "fouls"), fgMade, fgAttempted, threesMade, threesAttempted,
      });
    }
  }
  return { phase, periodLabel: label, period: shownPeriod, clock, home: side("home"), away: side("away"), players };
}
