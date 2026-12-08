import { describe, expect, it } from "vitest";
import { buildDeck, cardView, lineLabel, resolveState, tipoffLabel, type CardFacts, type DeckContext, type FeedRow, type PickRow, type GameRow, type PlayerRow, type TeamRow } from "@/lib/deck";

const teams: TeamRow[] = [
  { id: 1, abbr: "BOS", primary_color: "#007A33", secondary_color: "#BA9653" },
  { id: 2, abbr: "NYK", primary_color: null, secondary_color: null },
];
const games: GameRow[] = [{ id: "g1", home_team_id: 2, away_team_id: 1 }];
const players: PlayerRow[] = [{ id: "p1", full_name: "Jayson Tatum", headshot_url: null, jersey_number: "0" }];
const NOW = Date.parse("2026-12-07T20:00:30Z");
const ctx = (over: Partial<DeckContext> = {}): DeckContext => ({ nowMs: NOW, maxPriceAgeSeconds: 120, picks: [], ...over });
const row = (over: Partial<FeedRow> = {}): FeedRow => ({
  id: "c1", market_id: "m1", result: null, market_status: "open", sort_key: 1, subject: "player", player_id: "p1", team_id: 1, game_id: "g1", blurb: "Blurb",
  is_out: false, storyline_type: "hot_streak", tip_off_at: "2026-12-08T00:30:00Z", lock_at: "2026-12-08T00:30:00Z", state: "open", market_title: "Jayson Tatum: 25+ points",
  stat: "points", strike: 25, yes_ask_cents: 58, no_ask_cents: 42, prices_updated_at: "2026-12-07T20:00:00Z", ...over,
});

describe("buildDeck", () => {
  it("orders by sort_key and keeps one entry per card", () => {
    const deck = buildDeck([row({ id: "b", sort_key: 2 }), row({ id: "a", sort_key: 1 })], players, teams, games, ctx());
    expect(deck.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("builds the line row: stat and line, the opponent and the tip time in ET", () => {
    const [card] = buildDeck([row()], players, teams, games, ctx());
    expect(card.story.lineLabel).toBe("25+ PTS");
    expect(card.story.matchup).toBe("at NYK · 7:30 PM ET"); // BOS is away; 00:30Z is 7:30 PM EST the evening before
    expect(card.story.hook).toBe("Hot streak");
    expect(card.story.hookIcon).toBe("flame");
    expect(card.prices).toEqual({ yesCents: 58, noCents: 42 });
  });

  it("says vs at home and at on the road, with the opponent from the player's team", () => {
    const [home] = buildDeck([row({ team_id: 2 })], players, teams, games, ctx());
    expect(home.story.matchup).toBe("vs BOS · 7:30 PM ET");
    const [away] = buildDeck([row({ team_id: 1 })], players, teams, games, ctx());
    expect(away.story.matchup).toBe("at NYK · 7:30 PM ET");
  });

  it("shows the time only when the opponent is unknown", () => {
    const [noTeam] = buildDeck([row({ team_id: null })], players, teams, games, ctx());
    expect(noTeam.story.matchup).toBe("7:30 PM ET");
    const [noGame] = buildDeck([row({ game_id: "unknown" })], players, teams, games, ctx());
    expect(noGame.story.matchup).toBe("7:30 PM ET");
  });

  it("falls back, and never throws, when art data is missing", () => {
    const [card] = buildDeck([row({ player_id: null, team_id: 2, subject: "team", storyline_type: "weird", yes_ask_cents: null })], players, teams, games, ctx());
    expect(card.story.playerName).toBe("Jayson Tatum: 25+ points");
    expect(card.story.hookIcon).toBeUndefined(); // PlayerArt defaults to the bolt
    expect(card.story.hook).toBe("Storyline");
    expect(card.story.primaryColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(card.story.jerseyNumber).toBeNull();
    expect(card.prices).toBeNull();
  });

  it("picks the card state from the feed", () => {
    const deck = buildDeck(
      [
        row({ id: "a" }),
        row({ id: "b", yes_ask_cents: null }),
        row({ id: "c", state: "out", is_out: true }),
        row({ id: "d", state: "out", is_out: false }),
        row({ id: "e", state: "locked" }),
        row({ id: "f", state: "settled", result: "no", market_status: "settled" }),
        row({ id: "g", state: "final_pending" }),
      ],
      players, teams, games, ctx(),
    );
    expect(deck.map((c) => c.state)).toEqual(["open", "price-delayed", "ruled-out", "paused", "locked", "final-no-pick", "final-pending"]);
  });
});

const facts = (over: Partial<CardFacts> = {}): CardFacts => ({
  feedState: "open", lockAt: "2026-12-08T00:30:00Z", isOut: false, yesCents: 58, noCents: 42, pricesUpdatedAt: "2026-12-07T20:00:00Z",
  marketStatus: "open", result: null, pick: null, ...over,
});
const pick = (over: Partial<PickRow> = {}): PickRow => ({ card_id: "c1", side: "yes", price_cents: 58, stake_cents: 500, status: "open", ...over });
const state = (f: CardFacts, nowMs = NOW) => resolveState(f, nowMs, 120).state;

describe("resolveState: a price older than max_price_age_seconds (STO-160)", () => {
  it("an open card is Price delayed once its price is older than the limit, and not before", () => {
    expect(state(facts(), Date.parse("2026-12-07T20:02:00Z"))).toBe("open"); // exactly 120s: place_pick still accepts it
    expect(state(facts(), Date.parse("2026-12-07T20:02:01Z"))).toBe("price-delayed");
  });
  it("uses the limit it is given, so a setting change needs no code change", () => {
    expect(resolveState(facts(), NOW, 20).state).toBe("price-delayed"); // 30s old, limit 20s
    expect(resolveState(facts(), NOW, 60).state).toBe("open");
  });
  it("a price with no timestamp is Price delayed, like place_pick treats it", () => {
    expect(state(facts({ pricesUpdatedAt: null }))).toBe("price-delayed");
  });
  it("keeps the last price for the footer while delayed", () => {
    expect(cardView(facts(), Date.parse("2026-12-07T21:00:00Z"), 120).prices).toEqual({ yesCents: 58, noCents: 42 });
  });
  it("age only matters on open cards: a locked card with an old price stays Locked", () => {
    expect(state(facts({ feedState: "locked" }), Date.parse("2026-12-07T23:00:00Z"))).toBe("locked");
  });
});

describe("resolveState: tip-off", () => {
  const lockAt = "2026-12-07T20:05:00Z";
  it("an open or paused card is Locked from its lock time, whatever the feed said at load", () => {
    expect(state(facts({ lockAt, pricesUpdatedAt: "2026-12-07T20:04:50Z" }), Date.parse("2026-12-07T20:04:59Z"))).toBe("open");
    expect(state(facts({ lockAt }), Date.parse("2026-12-07T20:05:00Z"))).toBe("locked");
    expect(state(facts({ lockAt, feedState: "out", isOut: true }), Date.parse("2026-12-07T20:05:00Z"))).toBe("locked");
  });
  it("beats Price delayed: a card past tip-off with an old price reads Locked", () => {
    expect(state(facts({ lockAt }), Date.parse("2026-12-07T21:00:00Z"))).toBe("locked");
  });
});

describe("resolveState: picked and out of funds (STO-17)", () => {
  const funds = (balanceCents: number) => ({ balanceCents, stakeCents: 500 });
  it("an open card with the user's pick is Picked, even when its price has gone stale", () => {
    expect(state(facts({ pick: pick() }))).toBe("picked");
    expect(resolveState(facts({ pick: pick(), pricesUpdatedAt: null }), NOW, 120).state).toBe("picked");
  });
  it("a voided pick doesn't count: the card can be picked again", () => {
    expect(state(facts({ pick: pick({ status: "void" }) }))).toBe("open");
  });
  it("under the stake is Out of funds; exactly the stake is not", () => {
    expect(resolveState(facts(), NOW, 120, funds(499)).state).toBe("out-of-funds");
    expect(resolveState(facts(), NOW, 120, funds(500)).state).toBe("open");
  });
  it("status beats balance: Locked, Ruled out, Price delayed and Picked never read Out of funds", () => {
    expect(resolveState(facts({ feedState: "locked" }), NOW, 120, funds(0)).state).toBe("locked");
    expect(resolveState(facts({ feedState: "out", isOut: true }), NOW, 120, funds(0)).state).toBe("ruled-out");
    expect(resolveState(facts({ pricesUpdatedAt: null }), NOW, 120, funds(0)).state).toBe("price-delayed");
    expect(resolveState(facts({ pick: pick() }), NOW, 120, funds(0)).state).toBe("picked");
  });
});

describe("resolveState: every other state (spec §4)", () => {
  it.each([
    ["ESPN Out", facts({ feedState: "out", isOut: true }), "ruled-out"],
    ["market paused, not an ESPN Out", facts({ feedState: "out", marketStatus: "paused" }), "paused"],
    ["after tip-off", facts({ feedState: "locked" }), "locked"],
    ["in progress shows Locked in v1", facts({ feedState: "live" }), "locked"],
    ["final, no result yet", facts({ feedState: "final_pending" }), "final-pending"],
    ["settled, pick hit", facts({ feedState: "settled", result: "yes", pick: pick() }), "won"],
    ["settled, pick missed", facts({ feedState: "settled", result: "no", pick: pick() }), "lost"],
    ["settled void (scalar)", facts({ feedState: "settled", result: "scalar", pick: pick() }), "void"],
    ["settled, the settlement job's status wins", facts({ feedState: "settled", result: "yes", pick: pick({ status: "lost" }) }), "lost"],
    ["settled, no pick", facts({ feedState: "settled", result: "yes" }), "final-no-pick"],
  ] as const)("%s", (_n, f, want) => {
    expect(state(f)).toBe(want);
  });

  it("Final, no pick says which side hit", () => {
    expect(resolveState(facts({ feedState: "settled", result: "no" }), NOW, 120)).toEqual({ state: "final-no-pick", hit: "no" });
  });
  it("a market that voided with no pick has no side to show, so it reads Locked", () => {
    expect(state(facts({ feedState: "settled", result: "scalar" }))).toBe("locked");
  });
});

describe("picks on cards", () => {
  const settled = row({ state: "settled", result: "yes", market_status: "settled" });
  it("a voided pick shows only on the Void card, and a reissued live pick beats it", () => {
    const [v] = buildDeck([{ ...settled, result: "scalar" }], players, teams, games, ctx({ picks: [pick({ status: "void" })] }));
    expect(v.state).toBe("void");
    expect(v.pick).toEqual({ side: "yes", priceCents: 58, stakeCents: 500 });
    const [r] = buildDeck([row({ state: "locked" })], players, teams, games, ctx({ picks: [pick({ status: "void" }), pick({ side: "no", price_cents: 40 })] }));
    expect(r.pick).toEqual({ side: "no", priceCents: 40, stakeCents: 500 });
    const [l] = buildDeck([row({ state: "locked" })], players, teams, games, ctx({ picks: [pick({ status: "void" })] }));
    expect(l.pick).toBeNull();
  });
  it("carries the market id the Realtime channel filters on", () => {
    expect(buildDeck([row({ market_id: "m9" })], players, teams, games, ctx())[0].marketId).toBe("m9");
  });
});

describe("labels", () => {
  it("shows a half-point strike with its decimal and unknown stats as the market title", () => {
    expect(lineLabel("rebounds", 7.5, "t")).toBe("7.5+ REB");
    expect(lineLabel("blocks", 2, "Title")).toBe("Title");
    expect(lineLabel("points", null, "Title")).toBe("Title");
  });
  it("formats tip time in ET whatever the server zone is", () => {
    expect(tipoffLabel("2026-07-01T23:00:00Z")).toBe("7:00 PM"); // EDT
  });
});
