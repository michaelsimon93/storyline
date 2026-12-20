import { describe, expect, it } from "vitest";
import { buildDeck, cardView, lineLabel, resolveState, tipoffLabel, withLiveRows, type CardFacts, type DeckLive, type DeckContext, type FeedRow, type PickRow, type GameRow, type PlayerRow, type TeamRow } from "@/lib/deck";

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
    expect(card.story.matchup).toBe("at NYK"); // BOS is away
    expect(card.story.tipoff).toBe("7:30 PM ET"); // 00:30Z is 7:30 PM EST the evening before
    expect(card.story.hook).toBe("Hot streak");
    expect(card.story.hookIcon).toBe("flame");
    expect(card.prices).toEqual({ yesCents: 58, noCents: 42 });
  });

  it("says vs at home and at on the road, with the opponent from the player's team", () => {
    const [home] = buildDeck([row({ team_id: 2 })], players, teams, games, ctx());
    expect(home.story.matchup).toBe("vs BOS");
    const [away] = buildDeck([row({ team_id: 1 })], players, teams, games, ctx());
    expect(away.story.matchup).toBe("at NYK");
  });

  it("shows the time only when the opponent is unknown", () => {
    const [noTeam] = buildDeck([row({ team_id: null })], players, teams, games, ctx());
    expect(noTeam.story.matchup).toBe("");
    const [noGame] = buildDeck([row({ game_id: "unknown" })], players, teams, games, ctx());
    expect(noGame.story.matchup).toBe("");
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
    ["in progress (ESPN says so) is Live", facts({ feedState: "live" }), "live"],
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

describe("buildDeck: live stats (STO-255)", () => {
  const game = { game_id: "g1", home_score: 78, away_score: 74, period_label: "Q3", phase: "live" as const, clock: null, checked_at: "2026-12-07T20:00:00Z" };
  const p1 = {
    game_id: "g1", player_id: "p1", played: true, minutes: 28, points: 18, rebounds: 7, assists: 5, offensive_rebounds: 2,
    blocks: 1, fouls: 3, fg_made: 7, fg_attempted: 15, threes_made: 2, threes_attempted: 6,
  };
  const live = (over: Partial<DeckLive> = {}): DeckLive => ({ games: [game], players: [p1], staleSeconds: 180, ...over });
  const build = (r: Partial<FeedRow> = {}, c: Partial<DeckContext> = {}) => buildDeck([row({ state: "live", ...r })], players, teams, games, ctx(c))[0];

  it("gives a player card its stats side once its game has a live row, with the home team first", () => {
    const card = build({}, { live: live() });
    expect(card.live).toMatchObject({ home: { abbr: "NYK", score: 78 }, away: { abbr: "BOS", score: 74 }, value: 18, note: "7 to go" });
    // The Knicks have no colors in this table: the scoreboard falls back like the card does.
    expect(card.live!.home.primary).toMatch(/^#/);
  });

  it("has no stats side with the flag off, before the game has a row, or on a card the stats side can't show", () => {
    expect(build({}, {}).live).toBeNull();
    expect(build({}, { live: live({ games: [] }) }).live).toBeNull();
    expect(build({ subject: "team", player_id: null }, { live: live() }).live).toBeNull();
    expect(build({ stat: "steals" }, { live: live() }).live).toBeNull();
    expect(build({ strike: null }, { live: live() }).live).toBeNull();
  });

  it("reads the user's pick side for the zone, and treats a voided pick as no pick", () => {
    const pick = (status: PickRow["status"]): PickRow => ({ card_id: "c1", side: "no", price_cents: 40, stake_cents: 500, status });
    expect(build({}, { live: live(), picks: [pick("open")] }).live!.zone).toBe("var(--loss)");
    expect(build({}, { live: live(), picks: [pick("void")] }).live!.zone).toBe("var(--divider-idle)");
  });

  it("uses only its own player's row from the game", () => {
    const other = { ...p1, player_id: "p2", points: 40 };
    expect(build({}, { live: live({ players: [other] }) }).live).toMatchObject({ value: 0, playerStatus: "not-yet" });
  });
});

describe("withLiveRows", () => {
  const base = { gameId: "g1", playerId: "p1", stat: "points" as const, strike: 25, isOut: false, home: { abbr: "NYK", primary: "#006BB6" }, away: { abbr: "BOS", primary: "#007A33" }, playerColors: { primary: "#000000", secondary: "#FFFFFF" } };
  const g = (s: number) => ({ game_id: "g1", home_score: s, away_score: 0, period_label: "Q1", phase: "live" as const, clock: null, checked_at: "2026-12-07T20:00:00Z" });
  const pl = (pts: number, player_id = "p1") => ({ game_id: "g1", player_id, played: true, minutes: 1, points: pts, rebounds: 0, assists: 0, offensive_rebounds: 0, blocks: 0, fouls: 0, fg_made: 0, fg_attempted: 0, threes_made: 0, threes_attempted: 0 });

  it("lays newer Realtime rows over the server's, per game and per player", () => {
    const server = { game: g(10), player: pl(5) };
    expect(withLiveRows(base, server, { g1: g(12) }, {})).toEqual({ game: g(12), player: pl(5) });
    expect(withLiveRows(base, server, {}, { "g1:p1": pl(7), "g1:p2": pl(30, "p2") })).toEqual({ game: g(10), player: pl(7) });
  });

  it("gives a card its first stats when the game's first row arrives over Realtime", () => {
    expect(withLiveRows(base, null, { g1: g(2) }, {})).toEqual({ game: g(2), player: null });
    expect(withLiveRows(base, null, {}, { "g1:p1": pl(2) })).toBeNull(); // no game row yet: no stats side
    expect(withLiveRows(null, null, { g1: g(2) }, {})).toBeNull();
  });
});
