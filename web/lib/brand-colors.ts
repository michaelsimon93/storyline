// Why: the manifest and <meta name="theme-color"> can't read CSS variables, so they need a literal.
// This is the only TS file besides team colors allowed raw hex (scripts/check-raw-colors.mjs); a test
// keeps it equal to --bg in app/tokens.css.
export const BG_COLOR = "#07080b";
// Why: textOnTeamColor needs the real ink colors as hex to measure contrast (STO-43). A test keeps it equal to --text.
export const TEXT_COLOR = "#f4f5f7";
