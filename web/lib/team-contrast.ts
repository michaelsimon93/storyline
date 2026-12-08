// Text color on a team color (design.md §2, STO-148). Pure: colors come in as data, so this file
// holds no raw hex and stays outside the raw-color check's allowlist.

export const MIN_CONTRAST = 4.5; // WCAG AA for body text
// Why: the card's --sheen overlay lightens text and team color together, taking up to ~1.3:1 off the flat
// ratio. Aiming for 5.6:1 flat keeps all 30 teams at 4.5:1 or better under the peak sheen (STO-151, measured
// over the real table; 5.5 still failed one pair). Tested in test/StoryCard.test.tsx.
export const TEAM_TEXT_TARGET = 5.6;

export type Rgb = readonly [number, number, number];

export function parseHex(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) throw new Error(`Not a 6-digit hex color: ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex([r, g, b]: Rgb): string {
  return "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export interface TeamTextChoice {
  /** The team color to paint: unchanged unless neither text tone reached TEAM_TEXT_TARGET on it. */
  background: string;
  /** Which text token to use on it: "light" is --text, "dark" is --bg (the near-black ink). */
  tone: "light" | "dark";
  ratio: number;
}

/**
 * The rule: use whichever of the two text colors contrasts more with the team color. Mid-tone
 * blues, reds and greens (about 10 of the 60 colors) miss 5.6:1 with both inks (the sheen margin, STO-151); for those we darken the
 * team color in 4% steps until one passes. Light colors (Lakers gold) never darken: they take dark text. `light` and `dark` are the real text colors, so the ratio is
 * the one users get. Throws if the inks can't reach 5.6:1 even after darkening (a bad token change).
 */
export function textOnTeamColor(teamHex: string, light: string, dark: string): TeamTextChoice {
  const lightRgb = parseHex(light);
  const darkRgb = parseHex(dark);
  let bg = parseHex(teamHex);
  const best = (c: Rgb): Pick<TeamTextChoice, "tone" | "ratio"> => {
    const l = contrastRatio(c, lightRgb);
    const d = contrastRatio(c, darkRgb);
    return d > l ? { tone: "dark", ratio: d } : { tone: "light", ratio: l };
  };
  let pick = best(bg);
  for (let i = 0; pick.ratio < TEAM_TEXT_TARGET && i < 25; i++) {
    // Round each step, so the ratio we check is for the exact color we return.
    bg = bg.map((v) => Math.round(v * 0.96)) as unknown as Rgb;
    pick = best(bg);
  }
  if (pick.ratio < TEAM_TEXT_TARGET) throw new Error(`Neither text color reaches ${TEAM_TEXT_TARGET}:1 on ${teamHex}`);
  return { background: toHex(bg), ...pick };
}

/** How much team color the pick cell's glow starts with, before any step down (STO-213). */
export const GLOW_MIX = 0.4;

/**
 * The color a My Picks cell's team glow starts from (design.md §6, STO-213): the team color mixed into the surface,
 * so the cell reads as that team without becoming a team-color block. Text sits on it, so the mix steps down by 5%
 * until the dimmest ink (`dimmest`, --text-muted) holds 4.5:1. Most teams keep the full mix; a light primary
 * (the Spurs' silver) gets a fainter glow rather than dark text, so every cell uses the same inks.
 */
export function teamGlow(teamHex: string, surface: string, dimmest: string): { color: string; mix: number; ratio: number } {
  const team = parseHex(teamHex);
  const base = parseHex(surface);
  const ink = parseHex(dimmest);
  let mix = GLOW_MIX;
  for (;;) {
    const c = team.map((v, i) => Math.round(v * mix + base[i] * (1 - mix))) as unknown as Rgb;
    const ratio = contrastRatio(c, ink);
    if (ratio >= MIN_CONTRAST || mix <= 0) return { color: toHex(c), mix, ratio };
    mix = Math.max(0, Math.round((mix - 0.05) * 100) / 100);
  }
}
