// Why (STO-262): the live scoreboard shows team logos. ESPN serves them by its own team code, which matches ours
// (teams.abbr) for 24 of 30 teams; the rest are listed here (same codes as worker/src/domain/nbaTeams.ts).
// The browser loads the image straight from ESPN's CDN, like player headshots: no API call, so ADR-003 holds.
// If a URL ever breaks, the scoreboard falls back to the abbreviation.

const ESPN_CODE: Record<string, string> = { GSW: "gs", NOP: "no", NYK: "ny", SAS: "sa", UTA: "utah", WAS: "wsh" };

/** ESPN's 500px NBA logo for a team abbreviation ("PHX" → …/nba/500/phx.png). */
export function teamLogoUrl(abbr: string): string {
  const code = ESPN_CODE[abbr] ?? abbr.toLowerCase();
  return `https://a.espncdn.com/i/teamlogos/nba/500/${code}.png`;
}
