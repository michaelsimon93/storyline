// Each NBA team's short code: ours (`abbr`, the NBA's official abbreviation, shown in the app),
// and what Kalshi and ESPN call it. Kalshi and ESPN differ for 5 of the 30 teams.
// Colors are the teams' brand colors from memory, not verified against a source (STO-148 PR flags this).
// Verified against live Kalshi tickers and the ESPN scoreboard on 2026-11-13.

export interface TeamCodes {
  /** Storyline's own code for the team (teams.abbr). Independent of any provider. */
  abbr: string;
  kalshi: string;
  espn: string;
  /** Team colors as #RRGGBB, for card art (design.md §2). Static table: ESPN is not a color source in v1. */
  primary: string;
  secondary: string;
}

export const NBA_TEAMS: readonly TeamCodes[] = [
  { abbr: "ATL", kalshi: "ATL", espn: "ATL", primary: "#C8102E", secondary: "#C1D32F" }, { abbr: "BOS", kalshi: "BOS", espn: "BOS", primary: "#007A33", secondary: "#BA9653" }, { abbr: "BKN", kalshi: "BKN", espn: "BKN", primary: "#000000", secondary: "#FFFFFF" },
  { abbr: "CHA", kalshi: "CHA", espn: "CHA", primary: "#1D1160", secondary: "#00788C" }, { abbr: "CHI", kalshi: "CHI", espn: "CHI", primary: "#CE1141", secondary: "#000000" }, { abbr: "CLE", kalshi: "CLE", espn: "CLE", primary: "#860038", secondary: "#FDBB30" },
  { abbr: "DAL", kalshi: "DAL", espn: "DAL", primary: "#00538C", secondary: "#002B5E" }, { abbr: "DEN", kalshi: "DEN", espn: "DEN", primary: "#0E2240", secondary: "#FEC524" }, { abbr: "DET", kalshi: "DET", espn: "DET", primary: "#C8102E", secondary: "#1D42BA" },
  { abbr: "GSW", kalshi: "GSW", espn: "GS", primary: "#1D428A", secondary: "#FFC72C" },  { abbr: "HOU", kalshi: "HOU", espn: "HOU", primary: "#CE1141", secondary: "#000000" }, { abbr: "IND", kalshi: "IND", espn: "IND", primary: "#002D62", secondary: "#FDBB30" },
  { abbr: "LAC", kalshi: "LAC", espn: "LAC", primary: "#C8102E", secondary: "#1D428A" }, { abbr: "LAL", kalshi: "LAL", espn: "LAL", primary: "#552583", secondary: "#FDB927" }, { abbr: "MEM", kalshi: "MEM", espn: "MEM", primary: "#5D76A9", secondary: "#12173F" },
  { abbr: "MIA", kalshi: "MIA", espn: "MIA", primary: "#98002E", secondary: "#F9A01B" }, { abbr: "MIL", kalshi: "MIL", espn: "MIL", primary: "#00471B", secondary: "#EEE1C6" }, { abbr: "MIN", kalshi: "MIN", espn: "MIN", primary: "#0C2340", secondary: "#236192" },
  { abbr: "NOP", kalshi: "NOP", espn: "NO", primary: "#0C2340", secondary: "#C8102E" },  { abbr: "NYK", kalshi: "NYK", espn: "NY", primary: "#006BB6", secondary: "#F58426" },  { abbr: "OKC", kalshi: "OKC", espn: "OKC", primary: "#007AC1", secondary: "#EF3B24" },
  { abbr: "ORL", kalshi: "ORL", espn: "ORL", primary: "#0077C0", secondary: "#C4CED4" }, { abbr: "PHI", kalshi: "PHI", espn: "PHI", primary: "#006BB6", secondary: "#ED174C" }, { abbr: "PHX", kalshi: "PHX", espn: "PHX", primary: "#1D1160", secondary: "#E56020" },
  { abbr: "POR", kalshi: "POR", espn: "POR", primary: "#E03A3E", secondary: "#000000" }, { abbr: "SAC", kalshi: "SAC", espn: "SAC", primary: "#5A2D81", secondary: "#63727A" }, { abbr: "SAS", kalshi: "SAS", espn: "SA", primary: "#C4CED4", secondary: "#000000" },
  { abbr: "TOR", kalshi: "TOR", espn: "TOR", primary: "#CE1141", secondary: "#000000" }, { abbr: "UTA", kalshi: "UTA", espn: "UTAH", primary: "#002B5E", secondary: "#F9A01B" }, { abbr: "WAS", kalshi: "WAS", espn: "WSH", primary: "#002B5E", secondary: "#E31837" },
];

const byEspn = new Map(NBA_TEAMS.map((t) => [t.espn, t]));
const byKalshi = new Map(NBA_TEAMS.map((t) => [t.kalshi, t]));

export function abbrFromEspn(espnAbbr: string): string {
  const t = byEspn.get(espnAbbr);
  if (!t) throw new Error(`Unknown ESPN team abbreviation: ${espnAbbr}`);
  return t.abbr;
}

export function kalshiFromEspn(espnAbbr: string): string {
  const t = byEspn.get(espnAbbr);
  if (!t) throw new Error(`Unknown ESPN team abbreviation: ${espnAbbr}`);
  return t.kalshi;
}

export function isKalshiTeam(abbr: string): boolean {
  return byKalshi.has(abbr);
}

export function teamColors(abbr: string): { primary: string; secondary: string } {
  const t = NBA_TEAMS.find((x) => x.abbr === abbr);
  if (!t) throw new Error(`Unknown team abbreviation: ${abbr}`);
  return { primary: t.primary, secondary: t.secondary };
}
