// Sample data for /dev/components (STO-43): no backend calls. Team colors are copied from the real 30-team table
// (worker/src/domain/nbaTeams.ts), so this file is allowlisted for raw colors in scripts/check-raw-colors.mjs.
import type { CardStory, StoryCardProps } from "@/components/storyline/StoryCard";
import type { Boards, LeaderRow } from "@/lib/leaderboard";
import type { LoadedMyPicks } from "@/lib/load-my-picks";
import type { MyPickRow } from "@/lib/my-picks";
import type { FeedRow } from "@/lib/deck";

export const GRAY_HEADSHOT =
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
  matchup: "at NYK",
  tipoff: "7:30 PM ET",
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
  { name: "out-of-funds (claim ready)", props: { ...base, state: "out-of-funds", prices: PRICES, balanceCents: 320, claim: { available: true } } },
  { name: "out-of-funds (claimed)", props: { ...base, state: "out-of-funds", prices: PRICES, balanceCents: 320, claim: { available: false } } },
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
  { name: "live", props: { ...base, state: "live", prices: { yesCents: 71, noCents: 29 }, pick: PICK, period: "Q3", statRow: "18 PTS so far · needs 7 more" } },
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

// My Picks (STO-19): one row of each status, timed against a fixed clock so the catalog always shows the same rows.

const PICKS_NOW = Date.parse("2026-12-07T23:00:00Z");
const pickCard = (id: string, player: string, team: number, over: Partial<FeedRow> = {}): FeedRow => ({
  id, market_id: `m-${id}`, player_id: player, team_id: team, is_out: false, state: "open", lock_at: "2026-12-08T00:30:00Z", market_title: player,
  stat: "points", strike: 25, result: null, market_status: "open", yes_ask_cents: 58, no_ask_cents: 44, ...over,
  sort_key: 1, subject: "player", game_id: `g${team}`, storyline_type: "hot_streak", tip_off_at: over.lock_at ?? "2026-12-08T00:30:00Z",
  prices_updated_at: "2026-12-07T22:59:30Z",
  blurb: "Four straight games over this line, and the matchup tonight gives him plenty of room to keep it going.",
});
const myPick = (id: string, over: Partial<MyPickRow> = {}): MyPickRow => ({
  id: `k-${id}`, card_id: id, market_id: `m-${id}`, side: "yes", price_cents: 55, stake_cents: 500, status: "open", payout_cents: null, credit_id: null,
  created_at: "2026-12-07T21:00:00Z", settled_at: null, ...over,
});

export const SAMPLE_MY_PICKS: LoadedMyPicks = {
  loadedAt: PICKS_NOW,
  picks: [
    myPick("live", { price_cents: 58 }),
    myPick("pending", { price_cents: 47 }),
    myPick("upcoming", { price_cents: 52 }),
    myPick("out", { price_cents: 50 }),
    myPick("won", { status: "won", payout_cents: 909, settled_at: "2026-12-07T05:00:00Z" }),
    myPick("lost", { price_cents: 49, status: "lost", payout_cents: 0, settled_at: "2026-12-07T04:00:00Z" }),
    myPick("voidout", { side: "no", price_cents: 46, status: "void", payout_cents: 500, settled_at: "2026-12-06T05:00:00Z" }),
    myPick("dnp", { price_cents: 61, status: "void", payout_cents: 500, settled_at: "2026-12-06T04:00:00Z" }),
  ],
  cards: [
    pickCard("live", "p1", 1, { lock_at: "2026-12-07T22:00:00Z", yes_ask_cents: 71 }),
    pickCard("pending", "p2", 2, { lock_at: "2026-12-07T20:00:00Z", state: "final_pending", stat: "blocks", strike: 4, market_title: "4+ BLK" }),
    pickCard("upcoming", "p3", 3, { stat: "assists", strike: 8, lock_at: "2099-01-01T00:30:00Z" }), // far future: the screen re-checks the real clock
    pickCard("out", "p4", 4, { is_out: true, state: "out", strike: 30 }),
    pickCard("won", "p5", 5, { state: "settled", result: "yes", stat: "assists", strike: 9 }),
    pickCard("lost", "p6", 6, { state: "settled", result: "no" }),
    pickCard("voidout", "p7", 7, { is_out: true, state: "settled", result: "scalar", stat: "assists", strike: 8 }),
    pickCard("dnp", "p1", 1, { state: "settled", result: "scalar", stat: "threes", strike: 3 }),
  ],
  // A few headshots and a few initials discs, so the catalog shows both (STO-213).
  players: [
    { id: "p1", full_name: "Jayson Tatum", headshot_url: GRAY_HEADSHOT, jersey_number: "0" }, { id: "p2", full_name: "Victor Wembanyama", headshot_url: null, jersey_number: "0" },
    { id: "p3", full_name: "Stephen Curry", headshot_url: GRAY_HEADSHOT, jersey_number: "0" }, { id: "p4", full_name: "LeBron James", headshot_url: null, jersey_number: "0" },
    { id: "p5", full_name: "Shai Gilgeous-Alexander", headshot_url: GRAY_HEADSHOT, jersey_number: "0" }, { id: "p6", full_name: "Domantas Sabonis", headshot_url: null, jersey_number: "0" },
    { id: "p7", full_name: "Lauri Markkanen", headshot_url: null, jersey_number: "0" },
  ],
  teams: (["BOS", "SAS", "GSW", "LAL", "OKC", "SAC", "UTA"] as const).map((abbr, i) => ({
    id: i + 1, abbr, primary_color: TEAM_COLORS[abbr].primaryColor, secondary_color: TEAM_COLORS[abbr].secondaryColor,
  })),
  // Each sample team hosts the next one, so each sheet's header reads "BOS vs SAS" and so on.
  games: [1, 2, 3, 4, 5, 6, 7].map((t) => ({ id: `g${t}`, home_team_id: t, away_team_id: (t % 7) + 1 })),
  maxPriceAgeSeconds: 120,
};

/** Leaderboard sample (STO-236, STO-267): the B2 board's names, with you at #14 on Return. */
const LEADER_NAMES = ["BuzzerBeater", "Hoopz_Kid", "MikeTheSixth", "dimes_only", "RimRunner22", "TripleDbl", "glassEater",
  "LateFouls", "jaybird_23", "Corner3s", "AndOne", "Fastbreak", "PostUpPete"];
const sampleBoard = (values: number[], me: Omit<LeaderRow, "display_name" | "is_me">): LeaderRow[] => {
  // Rank like the SQL: ties share a rank.
  const rows = values.map((value, i) => ({
    rank: values.indexOf(value) + 1, display_name: LEADER_NAMES[i], value, is_me: false, behind_rank: null, behind_value: null,
  }));
  return [...rows, { ...me, display_name: "SwishFan482", is_me: true }];
};
export const SAMPLE_BOARDS: Boards = {
  return: sampleBoard([4218, 3140, 2795, 1962, 1508, 944, 610, 485, 220, 105, 0, -226, -498],
    { rank: 14, value: -634, behind_rank: 13, behind_value: 136 }),
  wins: sampleBoard([23, 19, 17, 17, 14, 12, 11, 9, 9, 8, 6, 5, 4], { rank: 14, value: 3, behind_rank: 13, behind_value: 1 }),
  volume: sampleBoard([184500, 96000, 61250, 42000, 38500, 25000, 21000, 15500, 12000, 9000, 7500, 6000, 5500],
    { rank: 14, value: 3000, behind_rank: 13, behind_value: 2500 }),
};
/** The same boards before you have a won or lost pick: you're not listed. */
export const SAMPLE_BOARDS_OFF: Boards = {
  return: SAMPLE_BOARDS.return.filter((r) => !r.is_me),
  wins: SAMPLE_BOARDS.wins.filter((r) => !r.is_me),
  volume: SAMPLE_BOARDS.volume.filter((r) => !r.is_me),
};
