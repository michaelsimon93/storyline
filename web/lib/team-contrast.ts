// Text color on a team color (design.md §2, STO-148). Pure: colors come in as data, so this file
// holds no raw hex and stays outside the raw-color check's allowlist.

export const MIN_CONTRAST = 4.5; // WCAG AA for body text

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
  /** The team color to paint: unchanged unless neither text tone reached 4.5:1 on it. */
  background: string;
  /** Which text token to use on it: "light" is --text, "dark" is --bg (the near-black ink). */
  tone: "light" | "dark";
  ratio: number;
}

/**
 * The rule: use whichever of the two text colors contrasts more with the team color. Mid-tone
 * blues and reds (about 5 of the 30 teams) miss 4.5:1 with both inks; for those we darken the
 * team color in 4% steps until one passes. Light colors (Lakers gold) never darken: they take dark text. `light` and `dark` are the real text colors, so the ratio is
 * the one users get. Throws if the inks can't reach 4.5:1 even after darkening (a bad token change).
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
  for (let i = 0; pick.ratio < MIN_CONTRAST && i < 25; i++) {
    // Round each step, so the ratio we check is for the exact color we return.
    bg = bg.map((v) => Math.round(v * 0.96)) as unknown as Rgb;
    pick = best(bg);
  }
  if (pick.ratio < MIN_CONTRAST) throw new Error(`Neither text color reaches ${MIN_CONTRAST}:1 on ${teamHex}`);
  return { background: toHex(bg), ...pick };
}
