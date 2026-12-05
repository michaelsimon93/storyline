import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MIN_CONTRAST, contrastRatio, parseHex, textOnTeamColor } from "@/lib/team-contrast";

// design.md tokens: --text and the near-black page background.
const LIGHT = "#f4f5f7";
const DARK = "#07080b";

// A few real primaries: the lightest, a mid-tone, a dark, and the extremes.
const TEAMS: Record<string, string> = {
  LAL_gold: "#fdb927", UTA_yellow: "#f9a01b", MIA_red: "#98002e", BOS_green: "#007a33",
  GSW_blue: "#1d428a", POR_red: "#e03a3e", SAS_silver: "#c4ced4", BKN_black: "#000000", WHITE: "#ffffff",
};

describe("textOnTeamColor", () => {
  it.each(Object.entries(TEAMS))("%s reaches 4.5:1", (_n, hex) => {
    const r = textOnTeamColor(hex, LIGHT, DARK);
    const text = parseHex(r.tone === "light" ? LIGHT : DARK);
    expect(contrastRatio(parseHex(r.background), text)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("leaves light and dark team colors unchanged", () => {
    for (const hex of [TEAMS.LAL_gold, TEAMS.UTA_yellow, TEAMS.GSW_blue, TEAMS.SAS_silver]) {
      expect(textOnTeamColor(hex, LIGHT, DARK).background).toBe(hex);
    }
  });

  it("darkens a bright blue that misses 4.5:1 with both inks", () => {
    const r = textOnTeamColor("#0066ff", LIGHT, DARK);
    expect(r.background).not.toBe("#0066ff");
    expect(r.tone).toBe("light");
    expect(r.ratio).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("gives light colors dark text (Lakers gold, Jazz yellow)", () => {
    expect(textOnTeamColor(TEAMS.LAL_gold, LIGHT, DARK).tone).toBe("dark");
    expect(textOnTeamColor(TEAMS.UTA_yellow, LIGHT, DARK).tone).toBe("dark");
  });

  it("gives dark colors light text", () => {
    expect(textOnTeamColor(TEAMS.GSW_blue, LIGHT, DARK).tone).toBe("light");
  });

  it("holds 4.5:1 for every color on a coarse RGB grid, the result always passes", () => {
    const steps = [0, 51, 102, 153, 204, 255];
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const hex = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
      expect(textOnTeamColor(hex, LIGHT, DARK).ratio, hex).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });

  // Attacks rounding: the ratio is measured on the unrounded darkened color, but the hex returned
  // (the color actually painted) is rounded. A brute force over all 16.7M colors finds 10,679 like this.
  it("the color it returns to paint still reaches 4.5:1, and the ratio it reports is that color's", () => {
    for (const hex of ["#006cfe", "#007eac", "#008195"]) {
      const r = textOnTeamColor(hex, LIGHT, DARK);
      const painted = contrastRatio(parseHex(r.background), parseHex(r.tone === "light" ? LIGHT : DARK));
      expect(painted, `${hex} -> ${r.background}`).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(r.ratio, hex).toBeCloseTo(painted, 6);
    }
  });

  it("fails loudly if the text tokens can't reach the target", () => {
    expect(() => textOnTeamColor("#101010", "#101010", "#050505")).toThrow(/5\.6:1/);
  });

  it("rejects a malformed color instead of guessing", () => {
    expect(() => textOnTeamColor("gold", LIGHT, DARK)).toThrow();
  });

  it("works for every color in the real 30-team table (worker/src/domain/nbaTeams.ts)", () => {
    // web can't import worker code, so read the table as text. A table change that breaks the rule fails here.
    const src = readFileSync(resolve(process.cwd(), "../worker/src/domain/nbaTeams.ts"), "utf8");
    const hexes = [...src.matchAll(/(?:primary|secondary): "(#[0-9A-Fa-f]{6})"/g)].map((m) => m[1]);
    expect(hexes).toHaveLength(60);
    for (const hex of hexes) {
      const r = textOnTeamColor(hex, LIGHT, DARK);
      const text = parseHex(r.tone === "light" ? LIGHT : DARK);
      expect(contrastRatio(parseHex(r.background), text), hex).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});
