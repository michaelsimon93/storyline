import { readFileSync } from "node:fs";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BG_COLOR, SURFACE_COLOR, TEXT_COLOR, TEXT_MUTED_COLOR, TRACK_COLOR } from "@/lib/brand-colors";
// @ts-expect-error plain .mjs script, shared with CI
import { findRawColors } from "../scripts/check-raw-colors.mjs";

const css = readFileSync("app/tokens.css", "utf8");
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"))![1];

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(token(a)), luminance(token(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("token contrast (design.md §7)", () => {
  // Small text pairs need 4.5:1.
  it.each([
    ["text", "bg"], ["text-2", "surface"], ["text-3", "surface"], ["text-muted", "surface"],
    ["text-muted", "surface-2"], ["text", "surface-raised"], ["yes-text", "yes-soft"], ["no-text", "no-soft"],
    ["yes-text", "bg"], ["win", "surface"], ["loss", "surface"], ["void", "surface"], ["error", "surface-2"],
    ["reward-ink", "reward"], ["text-disabled", "surface-2"],
    // Podium rank badges (STO-236): a dark numeral on each medal.
    ["medal-ink", "reward"], ["medal-ink", "medal-silver"], ["medal-ink", "medal-bronze"],
  ])("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  // Filled YES/NO carry large text only (≥18.66px bold), which needs 3:1.
  it.each([["text", "yes"], ["text", "no"]])("%s on filled %s is at least 3:1 (large text only)", (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});

describe("tokens file", () => {
  it("BG_COLOR (manifest, theme-color) matches --bg", () => {
    expect(BG_COLOR.toLowerCase()).toBe(token("bg").toLowerCase());
  });

  it("TEXT_COLOR (the ink textOnTeamColor measures against) matches --text", () => {
    expect(TEXT_COLOR.toLowerCase()).toBe(token("text").toLowerCase());
  });

  it("TRACK_COLOR (what the live meter's fill is measured on) matches --surface-raised", () => {
    expect(TRACK_COLOR.toLowerCase()).toBe(token("surface-raised").toLowerCase());
  });

  it("SURFACE_COLOR and TEXT_MUTED_COLOR (what teamGlow mixes into and measures) match --surface and --text-muted", () => {
    expect(SURFACE_COLOR.toLowerCase()).toBe(token("surface").toLowerCase());
    expect(TEXT_MUTED_COLOR.toLowerCase()).toBe(token("text-muted").toLowerCase());
  });
});

describe("check-raw-colors", () => {
  function project(files: Record<string, string>) {
    const root = mkdtempSync(join(tmpdir(), "colors-"));
    for (const dir of ["app", "components", "lib"]) mkdirSync(join(root, dir), { recursive: true });
    for (const [path, body] of Object.entries(files)) writeFileSync(join(root, path), body);
    return root;
  }

  it("passes on the real tree", () => {
    expect(findRawColors(".")).toEqual([]);
  });

  it("flags hex, rgb() and hsl() outside the allowlist, with file and line", () => {
    const root = project({
      "components/A.tsx": 'const a = "#fff";\nconst b = "rgba(0,0,0,.5)";',
      "app/x.css": "a { color: hsl(10 20% 30%); }",
    });
    expect(findRawColors(root)).toEqual([
      "app/x.css:1: hsl(",
      "components/A.tsx:1: #fff",
      "components/A.tsx:2: rgba(",
    ]);
  });

  it("skips allowlisted files", () => {
    const root = project({ "app/tokens.css": ":root{--bg:#07080b}", "lib/brand-colors.ts": 'export const X = "#07080b";' });
    expect(findRawColors(root)).toEqual([]);
  });
});
