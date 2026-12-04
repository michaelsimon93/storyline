// Why: the manifest and <meta name="theme-color"> can't read CSS variables, so they need a literal.
// This is the only TS file besides team colors allowed raw hex (scripts/check-raw-colors.mjs); a test
// keeps it equal to --bg in app/tokens.css.
export const BG_COLOR = "#07080b";
