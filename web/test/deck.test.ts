import { describe, expect, it } from "vitest";
import { buildDeck, lineLabel, tipoffLabel, type FeedRow, type GameRow, type PlayerRow, type TeamRow } from "@/lib/deck";

const teams: TeamRow[] = [
  { id: 1, abbr: "BOS", primary_color: "#007A33", secondary_color: "#BA9653" },
  { id: 2, abbr: "NYK", primary_color: null, secondary_color: null },
];
const games: GameRow[] = [{ id: "g1", home_team_id: 2, away_team_id: 1 }];
const players: PlayerRow[] = [{ id: "p1", full_name: "Jayson Tatum", headshot_url: null, jersey_number: "0" }];
const row = (over: Partial<FeedRow> = {}): FeedRow => ({
  id: "c1", sort_key: 1, subject: "player", player_id: "p1", team_id: 1, game_id: "g1", blurb: "Blurb",
  is_out: false, storyline_type: "hot_streak", tip_off_at: "2026-12-08T00:30:00Z", state: "open", market_title: "Jayson Tatum: 25+ points",
  stat: "points", strike: 25, yes_ask_cents: 58, no_ask_cents: 42, prices_updated_at: "2026-12-07T20:00:00Z", ...over,
});

describe("buildDeck", () => {
  it("orders by sort_key and keeps one entry per card", () => {
    const deck = buildDeck([row({ id: "b", sort_key: 2 }), row({ id: "a", sort_key: 1 })], players, teams, games);
    expect(deck.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("builds the line row: stat and line, the opponent and the tip time in ET", () => {
    const [card] = buildDeck([row()], players, teams, games);
    expect(card.story.lineLabel).toBe("25+ PTS");
    expect(card.story.matchup).toBe("vs NYK · 7:30 PM ET"); // 00:30Z is 7:30 PM EST the evening before
    expect(card.story.hook).toBe("Hot streak");
    expect(card.prices).toEqual({ yesCents: 58, noCents: 42 });
  });

  it("finds the opponent from the player's team, whichever side they are on", () => {
    const [card] = buildDeck([row({ team_id: 2 })], players, teams, games);
    expect(card.story.matchup).toContain("vs BOS");
  });

  it("falls back, and never throws, when art data is missing", () => {
    const [card] = buildDeck([row({ player_id: null, team_id: 2, subject: "team", storyline_type: "weird", yes_ask_cents: null })], players, teams, games);
    expect(card.story.playerName).toBe("Jayson Tatum: 25+ points");
    expect(card.story.hook).toBe("Storyline");
    expect(card.story.primaryColor).toMatch(/^#[0-9a-f]{6}$/i);
    expect(card.story.jerseyNumber).toBeNull();
    expect(card.prices).toBeNull();
  });

  it("picks the card state the feed can tell apart", () => {
    const deck = buildDeck(
      [
        row({ id: "a" }),
        row({ id: "b", yes_ask_cents: null }),
        row({ id: "c", state: "out", is_out: true }),
        row({ id: "d", state: "out", is_out: false }),
        row({ id: "e", state: "locked" }),
        row({ id: "f", state: "settled" }),
        row({ id: "g", state: "final_pending" }),
      ],
      players, teams, games,
    );
    expect(deck.map((c) => c.state)).toEqual(["open", "price-delayed", "ruled-out", "paused", "locked", "locked", "locked"]);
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
