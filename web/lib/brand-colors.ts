// Why: the manifest and <meta name="theme-color"> can't read CSS variables, so they need a literal.
// This is the only TS file besides team colors allowed raw hex (scripts/check-raw-colors.mjs); a test
// keeps it equal to --bg in app/tokens.css.
export const BG_COLOR = "#07080b";
// Why: textOnTeamColor needs the real ink colors as hex to measure contrast (STO-43). A test keeps it equal to --text.
export const TEXT_COLOR = "#f4f5f7";
// Why: teams.primary_color/secondary_color are nullable (STO-148), and a card without them must still render.
// Neutral grays that sit near --surface-2 / --border, so a missing color reads as plain, not broken.
export const FALLBACK_TEAM_PRIMARY = "#3a3f4b";
export const FALLBACK_TEAM_SECONDARY = "#9aa0ad";
// Why: teamGlow (lib/team-contrast.ts) mixes a team color into the pick cell's surface and measures the dimmest text on it
// (STO-213). A test keeps these equal to --surface and --text-muted.
export const SURFACE_COLOR = "#10121a";
export const TEXT_MUTED_COLOR = "#9aa0ae";
// Why: the live meter's track. The team-color fill must hold 2:1 on it (design.md §3 Live stats side), so the rule needs
// the hex. A test keeps it equal to --surface-raised.
export const TRACK_COLOR = "#2a2f3d";
