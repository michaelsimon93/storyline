import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { teamLogoUrl } from "@/lib/team-logos";

describe("teamLogoUrl", () => {
  // The worker's team table is the one record of ESPN's codes: every team's logo URL must use its ESPN code.
  const source = readFileSync("../worker/src/domain/nbaTeams.ts", "utf8");
  const teams = [...source.matchAll(/abbr: "(\w+)", kalshi: "\w+", espn: "(\w+)"/g)].map((m) => ({ abbr: m[1], espn: m[2] }));

  it("covers all 30 teams with ESPN's code, including the 6 that differ from ours", () => {
    expect(teams).toHaveLength(30);
    for (const t of teams) expect(teamLogoUrl(t.abbr)).toBe(`https://a.espncdn.com/i/teamlogos/nba/500/${t.espn.toLowerCase()}.png`);
  });
});
