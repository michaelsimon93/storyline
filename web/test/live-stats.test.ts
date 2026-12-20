import { describe, expect, it } from "vitest";
import {
  boxStrip, clashesWithZone, isStale, liveView, meterFill, meterPosition, progressNote, statValue, updatedLabel,
  LINE_AT, type GameLiveRow, type LiveViewInput, type PlayerLiveRow,
} from "@/lib/live-stats";

const P: PlayerLiveRow = {
  game_id: "g1", player_id: "p1", played: true, minutes: 28, points: 18, rebounds: 7, assists: 5, offensive_rebounds: 2,
  blocks: 1, fouls: 3, fg_made: 7, fg_attempted: 15, threes_made: 2, threes_attempted: 6,
};
const G: GameLiveRow = { game_id: "g1", home_score: 78, away_score: 74, period_label: "Q3", phase: "live", clock: "6:20", checked_at: "2026-12-19T02:42:00Z" };
const NOW = Date.parse("2026-12-19T02:43:00Z");

describe("statValue", () => {
  it("sums PRA and reads threes made", () => {
    expect(statValue("pra", P)).toBe(30);
    expect(statValue("threes", P)).toBe(2);
    expect(statValue("rebounds", P)).toBe(7);
  });
});

describe("boxStrip (spec §4 table)", () => {
  const labels = (s: Parameters<typeof boxStrip>[0]) => boxStrip(s, P).map((c) => c.label);
  it("picks four stats per card stat: always MIN, PTS on any non-points line", () => {
    expect(labels("points")).toEqual(["MIN", "FG", "3PT", "AST"]);
    expect(labels("rebounds")).toEqual(["MIN", "PTS", "OREB", "BLK"]);
    expect(labels("assists")).toEqual(["MIN", "PTS", "FG", "REB"]);
    expect(labels("threes")).toEqual(["MIN", "PTS", "3PT", "FG"]);
    expect(labels("pra")).toEqual(["MIN", "PTS", "REB", "AST"]);
  });
  it("shows made-attempted pairs", () => {
    expect(boxStrip("points", P).map((c) => c.value)).toEqual(["28", "7-15", "2-6", "5"]);
    expect(boxStrip("threes", P).map((c) => c.value)).toEqual(["28", String(P.points), "2-6", "7-15"]);
  });
});

describe("progressNote", () => {
  it("counts to go for YES or no pick, and to spare for NO (line − value − 1)", () => {
    expect(progressNote(18, 25, "yes")).toBe("7 to go");
    expect(progressNote(18, 25, null)).toBe("7 to go");
    expect(progressNote(9, 12, "no")).toBe("2 to spare");
    expect(progressNote(11, 12, "no")).toBe("0 to spare");
  });
  it("says nothing once the line is reached", () => {
    expect(progressNote(25, 25, "yes")).toBeNull();
    expect(progressNote(31, 25, "no")).toBeNull();
  });
});

describe("meterPosition", () => {
  it("places the value against the line mark, and snaps to the end once reached however far over", () => {
    expect(meterPosition(0, 25)).toBe(0);
    expect(meterPosition(12.5, 25)).toBeCloseTo(LINE_AT / 2);
    expect(meterPosition(24, 25)).toBeLessThan(LINE_AT);
    expect(meterPosition(25, 25)).toBe(1);
    expect(meterPosition(60, 25)).toBe(1);
  });
});

describe("meter fill rule (design.md §3)", () => {
  it("uses the primary when it reads on the track and doesn't clash with the zone", () => {
    expect(meterFill("#F58426", "#006BB6", "yes")).toBe("#F58426"); // Knicks orange
  });
  it("falls to the secondary when the primary is under 2:1 on the track (Nuggets navy → gold)", () => {
    expect(meterFill("#0E2240", "#FEC524", null)).toBe("#FEC524");
  });
  it("falls to the secondary when the primary is the zone's hue: green on YES, red on NO", () => {
    expect(clashesWithZone("#007A33", "yes")).toBe(true);
    expect(meterFill("#007A33", "#BA9653", "yes")).toBe("#BA9653"); // Celtics on a YES pick
    expect(meterFill("#007A33", "#BA9653", "no")).toBe("#007A33"); // green is fine on NO
    expect(meterFill("#007A33", "#BA9653", null)).toBe("#007A33"); // neutral zone: no clash
    expect(clashesWithZone("#CE1141", "no")).toBe(true);
  });
  it("falls to --text-3 when neither team color works", () => {
    expect(meterFill("#CE1141", "#000000", "no")).toBe("var(--text-3)");
  });
  it("never counts a muted color as a clash", () => {
    expect(clashesWithZone("#8A9A8F", "yes")).toBe(false);
  });
});

describe("stale", () => {
  it("is stale only past the limit, and labels the check time in ET", () => {
    expect(isStale(G.checked_at, NOW, 180)).toBe(false);
    expect(isStale(G.checked_at, NOW + 180_000, 180)).toBe(true);
    expect(updatedLabel(G.checked_at)).toBe("9:42 PM");
  });
});

describe("liveView", () => {
  const input = (over: Partial<LiveViewInput> = {}, facts: Partial<LiveViewInput["facts"]> = {}): LiveViewInput => ({
    facts: { game: G, player: P, ...facts },
    stat: "points", strike: 25, isOut: false, side: "yes",
    home: { abbr: "NYK", primary: "#006BB6" }, away: { abbr: "BOS", primary: "#007A33" },
    playerColors: { primary: "#F58426", secondary: "#006BB6" },
    ...over,
  });

  it("builds the stats side for a live game", () => {
    const v = liveView(input(), NOW, 180);
    expect(v).toMatchObject({
      home: { abbr: "NYK", score: 78 }, away: { abbr: "BOS", score: 74 }, periodLabel: "Q3", loser: null,
      statLabel: "PTS", line: 25, value: 18, playerStatus: "played", note: "7 to go", zone: "var(--win)", fill: "#F58426", staleLabel: null,
    });
    expect(v.box).toHaveLength(4);
  });

  it("never marks a leader during a game, and mutes the loser on Final with no progress note", () => {
    const v = liveView(input({}, { game: { ...G, phase: "final", period_label: "FINAL", home_score: 101, away_score: 104 } }), NOW, 180);
    expect(v.loser).toBe("home");
    expect(v.note).toBeNull();
  });

  it("says Hasn't played yet when ESPN has no stats for him, or no row at all, and keeps the meter at 0", () => {
    for (const player of [{ ...P, played: false, points: 0 }, null]) {
      const v = liveView(input({}, { player }), NOW, 180);
      expect(v.playerStatus).toBe("not-yet");
      expect(v.note).toBe("Hasn't played yet");
      expect(v.position).toBe(0);
      expect(v.box.map((c) => c.value)).toEqual(["0", "0-0", "0-0", "0"]);
    }
  });

  it("says Not playing only from ESPN's Out status, and stats win if he plays anyway", () => {
    expect(liveView(input({ isOut: true }, { player: null }), NOW, 180).note).toBe("Not playing");
    expect(liveView(input({ isOut: true }), NOW, 180).playerStatus).toBe("played");
  });

  it("shows when it last heard once stale, but not on a final game", () => {
    expect(liveView(input(), NOW + 200_000, 180).staleLabel).toBe("Updated 9:42 PM");
    expect(liveView(input({}, { game: { ...G, phase: "final" } }), NOW + 200_000, 180).staleLabel).toBeNull();
  });

  it("colors the zone by pick side", () => {
    expect(liveView(input({ side: "no" }), NOW, 180).zone).toBe("var(--loss)");
    expect(liveView(input({ side: null }), NOW, 180).zone).toBe("var(--divider-idle)");
  });
});
