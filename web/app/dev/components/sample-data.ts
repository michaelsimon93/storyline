// Sample data for /dev/components (STO-43): no backend calls. Team colors are copied from the real 30-team table
// (worker/src/domain/nbaTeams.ts), so this file is allowlisted for raw colors in scripts/check-raw-colors.mjs.
import type { CardStory, StoryCardProps } from "@/components/storyline/StoryCard";

const GRAY_HEADSHOT =
  "data:image/svg+xml;utf8," +
  encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><circle cx='60' cy='44' r='26' fill='gray'/><rect x='18' y='74' width='84' height='46' rx='22' fill='gray'/></svg>");

export const TEAM_COLORS = {
  LAL: { primaryColor: "#552583", secondaryColor: "#FDB927" }, // gold: the lightest, takes dark ink
  UTA: { primaryColor: "#002B5E", secondaryColor: "#F9A01B" },
  SAS: { primaryColor: "#C4CED4", secondaryColor: "#000000" },
  BOS: { primaryColor: "#007A33", secondaryColor: "#BA9653" },
  OKC: { primaryColor: "#007AC1", secondaryColor: "#EF3B24" },
  SAC: { primaryColor: "#5A2D81", secondaryColor: "#63727A" },
  GSW: { primaryColor: "#1D428A", secondaryColor: "#FFC72C" },
} as const;

const BLURB = "He's cleared 25 in five of his last six, and Boston has given up the third-most points to wings. Easy one to take.";

export const STORY: CardStory = {
  hook: "Hot streak",
  hookIcon: "flame",
  playerName: "Jayson Tatum",
  teamAbbr: "BOS",
  position: "F",
  jerseyNumber: "0",
  headshotUrl: null,
  ...TEAM_COLORS.BOS,
  lineLabel: "25+ PTS",
  matchup: "vs NYK · 7:30 PM",
  blurb: BLURB,
};

const PRICES = { yesCents: 58, noCents: 42 };
const PICK = { side: "yes", priceCents: 58, stakeCents: 500 } as const;
const base = { story: STORY, stakeCents: 500 };

export const CARD_SAMPLES: { name: string; props: Exclude<StoryCardProps, { state: "loading" }> }[] = [
  { name: "open", props: { ...base, state: "open", prices: PRICES } },
  { name: "picked", props: { ...base, state: "picked", prices: PRICES, pick: PICK } },
  { name: "price-delayed", props: { ...base, state: "price-delayed", prices: PRICES, pricesUpdatedAt: "2026-12-07T19:45:00Z" } },
  { name: "price-delayed (no price yet)", props: { ...base, state: "price-delayed", prices: null } },
  { name: "price-delayed (time unknown)", props: { ...base, state: "price-delayed", prices: PRICES, pricesUpdatedAt: null } },
  { name: "out-of-funds (claim ready)", props: { ...base, state: "out-of-funds", prices: PRICES, balanceCents: 320, claim: { available: true, amountCents: 1000 } } },
  { name: "out-of-funds (claimed)", props: { ...base, state: "out-of-funds", prices: PRICES, balanceCents: 320, claim: { available: false, amountCents: 1000 } } },
  { name: "ruled-out (picked)", props: { ...base, state: "ruled-out", pick: PICK } },
  { name: "ruled-out (no pick)", props: { ...base, state: "ruled-out" } },
  { name: "paused", props: { ...base, state: "paused" } },
  { name: "locked (picked)", props: { ...base, state: "locked", prices: { yesCents: 71, noCents: 29 }, pick: PICK } },
  { name: "locked (no pick)", props: { ...base, state: "locked", prices: PRICES } },
  { name: "final-pending", props: { ...base, state: "final-pending", prices: PRICES, pick: PICK, statRow: "Finished with 31 PTS · needed 25" } },
  { name: "won", props: { ...base, state: "won", pick: PICK, statRow: "Finished with 31 PTS · needed 25" } },
  { name: "lost", props: { ...base, state: "lost", pick: PICK, statRow: "Finished with 19 PTS · needed 25" } },
  { name: "void (didn't play)", props: { ...base, state: "void", pick: PICK } },
  { name: "void (ruled out)", props: { ...base, state: "void", pick: PICK, settlement: { ruledOut: true } } },
  { name: "final-no-pick", props: { ...base, state: "final-no-pick", settlement: { hit: "yes" }, statRow: "Finished with 31 PTS · needed 25" } },
  { name: "live (v1.1)", props: { ...base, state: "live", prices: { yesCents: 71, noCents: 29 }, pick: PICK, period: "Q3", statRow: "18 PTS so far · needs 7 more" } },
];

// The art area's variants (design.md §3, STO-152): headshot, number disc, initials disc (no number), plus the
// lightest teams, where the dark ink applies.
export const ART_SAMPLES: { name: string; story: CardStory }[] = [
  { name: "headshot", story: { ...STORY, headshotUrl: GRAY_HEADSHOT } },
  { name: "number disc", story: STORY },
  { name: "bolt hook (any hook but Hot streak)", story: { ...STORY, hook: "Revenge game", hookIcon: "bolt" } },
  { name: "initials disc (no number), Lakers gold", story: { ...STORY, playerName: "Dalton Knecht", teamAbbr: "LAL", position: "G", jerseyNumber: null, ...TEAM_COLORS.LAL } },
  { name: "number disc, Jazz yellow", story: { ...STORY, playerName: "Lauri Markkanen", teamAbbr: "UTA", position: "F", jerseyNumber: "23", ...TEAM_COLORS.UTA } },
  { name: "initials disc, Spurs silver", story: { ...STORY, playerName: "Victor Wembanyama", teamAbbr: "SAS", position: "C", jerseyNumber: null, ...TEAM_COLORS.SAS } },
  { name: "initials disc, darkened mid-tone (Thunder)", story: { ...STORY, playerName: "Shai Gilgeous-Alexander", teamAbbr: "OKC", position: "G", jerseyNumber: null, ...TEAM_COLORS.OKC } },
  { name: "initials disc, worst case (Kings)", story: { ...STORY, playerName: "Domantas Sabonis", teamAbbr: "SAC", position: "C", jerseyNumber: null, ...TEAM_COLORS.SAC } },
];
export const ART_CARD = { stakeCents: 500, state: "open" as const, prices: PRICES };
