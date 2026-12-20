import { render, screen, fireEvent, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CARD_SAMPLES } from "@/app/dev/components/sample-data";
import { StoryCard, hasStatsSide } from "@/components/storyline/StoryCard";
import { liveSummary } from "@/components/storyline/LiveStatsSide";
import { liveView, LINE_AT, type GameLiveRow, type LiveViewInput, type PlayerLiveRow } from "@/lib/live-stats";

const NOW = Date.parse("2026-12-19T02:43:00Z");
const G: GameLiveRow = { game_id: "g1", home_score: 78, away_score: 74, period_label: "Q3", phase: "live", clock: "6:20", checked_at: "2026-12-19T02:42:00Z" };
const P: PlayerLiveRow = {
  game_id: "g1", player_id: "p1", played: true, minutes: 28, points: 18, rebounds: 7, assists: 5, offensive_rebounds: 2,
  blocks: 1, fouls: 3, fg_made: 7, fg_attempted: 15, threes_made: 2, threes_attempted: 6,
};
const view = (over: Partial<LiveViewInput> = {}, game: Partial<GameLiveRow> = {}, player: PlayerLiveRow | null = P, now = NOW) =>
  liveView({
    facts: { game: { ...G, ...game }, player }, stat: "points", strike: 25, isOut: false, side: "yes",
    home: { abbr: "NYK", primary: "#006BB6" }, away: { abbr: "BOS", primary: "#007A33" },
    playerColors: { primary: "#F58426", secondary: "#006BB6" }, ...over,
  }, now, 180);
const sample = (name: string) => CARD_SAMPLES.find((s) => s.name === name)!.props;
const stats = () => screen.getByTestId("live-stats");

describe("story card stats side (design.md §3 Live stats side)", () => {
  it("a Live card with stats opens on the stats side, reading as one sentence", () => {
    const { container } = render(<StoryCard {...sample("live")} live={view()} />);
    expect(container.querySelector("article")).toHaveAttribute("data-side", "stats");
    expect(stats()).toHaveAccessibleName("BOS 74, NYK 78, 6:20 left in the third quarter. Jayson Tatum 18 of 25 points, 7 to go.");
    // The center is the period alone: no LIVE label (Michael, STO-262). Each side shows the team's logo.
    expect(within(stats()).queryByText("LIVE")).toBeNull();
    expect(within(stats()).getByTestId("live-period")).toHaveTextContent(/^Q3$/);
    // The clock sits under the quarter (STO-266).
    expect(within(stats()).getByTestId("live-clock")).toHaveTextContent(/^6:20$/);
    expect(within(stats()).getAllByTestId("team-logo").map((i) => i.getAttribute("src"))).toEqual([
      "https://a.espncdn.com/i/teamlogos/nba/500/bos.png",
      "https://a.espncdn.com/i/teamlogos/nba/500/ny.png",
    ]);
    // Away on the left, home on the right (Michael, STO-263): NYK is home here.
    expect(within(stats()).getByText("74").compareDocumentPosition(within(stats()).getByText("78")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(stats()).getByText("7 to go")).toBeInTheDocument();
    expect(within(stats()).getAllByText(/^(MIN|FG|3PT|AST)$/)).toHaveLength(4);
    // The footer on this side matches the story side's Live footer.
    expect(screen.getAllByText("Your YES at 58% · now 71%")[0]).toBeInTheDocument();
  });

  it("under a minute the clock shows ESPN's tenths as sent", () => {
    render(<StoryCard {...sample("live")} live={view({}, { clock: "45.3" })} />);
    expect(screen.getByTestId("live-clock")).toHaveTextContent(/^45\.3$/);
  });

  it("the flip button shows the story and back, and the hidden side is inert", () => {
    const { container } = render(<StoryCard {...sample("live")} live={view()} />);
    const article = container.querySelector("article")!;
    fireEvent.click(screen.getByRole("button", { name: "Show story" }));
    expect(article).toHaveAttribute("data-side", "story");
    expect(screen.getByTestId("live-stats").closest("[inert]")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show stats" }));
    expect(article).toHaveAttribute("data-side", "stats");
    expect(screen.getByTestId("live-stats").closest("[inert]")).toBeNull();
  });

  it("turns over --motion-flip, and crossfades instead under reduced motion", () => {
    const { container } = render(<StoryCard {...sample("live")} live={view()} />);
    const rotor = container.querySelector("[class*='preserve-3d']")!;
    expect(rotor.className).toContain("duration-(--motion-flip)");
    expect(rotor.className).toContain("motion-reduce:transition-none");
    fireEvent.click(screen.getByRole("button", { name: "Show story" }));
    expect(rotor.className).toContain("motion-safe:[transform:rotateY(180deg)]");
    expect(stats().closest("[inert]")!.className).toContain("motion-reduce:opacity-0");
  });

  it("makes each face its own stacking context, so WebKit can't paint the far side's z-10 hook tag mirrored", () => {
    const { container } = render(<StoryCard {...sample("live")} live={view()} />);
    const tags = container.querySelectorAll("[data-testid=hook-tag]");
    expect(tags).toHaveLength(2);
    for (const tag of tags) expect(tag.closest("[class*='backface-visibility']")!.className).toMatch(/\bisolate\b/);
  });

  it("has no flip and no stats side before tip-off, or with no stats yet", () => {
    render(<StoryCard {...sample("open")} live={view()} />);
    expect(screen.queryByTestId("live-stats")).toBeNull();
    expect(screen.queryByTestId("flip")).toBeNull();
  });

  it("a Live card without stats is the story card as before", () => {
    const { container } = render(<StoryCard {...sample("live")} live={null} />);
    expect(container.querySelector("article")).not.toHaveAttribute("data-side");
    expect(screen.queryByTestId("flip")).toBeNull();
  });

  it("Final: FINAL in the center, the loser muted, no progress note, the result footer", () => {
    render(<StoryCard {...sample("won")} live={view({}, { phase: "final", period_label: "FINAL", home_score: 101, away_score: 104 }, { ...P, points: 31 })} />);
    const board = screen.getByTestId("live-scoreboard");
    expect(within(board).getByText("FINAL")).toBeInTheDocument();
    expect(within(board).queryByText("LIVE")).toBeNull();
    expect(within(board).getByText("101")).toHaveClass("text-text-muted");
    expect(within(board).getByText("104")).toHaveClass("text-text");
    expect(screen.queryByTestId("live-note")).toBeNull();
    expect(screen.getAllByText("WON · $8.62")[0]).toBeInTheDocument();
  });

  it("a logo that fails to load falls back to the team's abbreviation", () => {
    render(<StoryCard {...sample("live")} live={view()} />);
    const board = screen.getByTestId("live-scoreboard");
    fireEvent.error(within(board).getAllByTestId("team-logo")[0]);
    expect(within(board).getByTestId("team-abbr")).toHaveTextContent("BOS");
    expect(within(board).getAllByTestId("team-logo")).toHaveLength(1);
  });

  it("no clock at a break or on Final, even if a stale one is in the row", () => {
    const { rerender } = render(<StoryCard {...sample("live")} live={view({}, { period_label: "HALF", phase: "break", clock: "0.0" })} />);
    expect(screen.queryByTestId("live-clock")).toBeNull();
    expect(screen.getByTestId("live-period")).toHaveTextContent("HALF");
    rerender(<StoryCard {...sample("won")} live={view({}, { phase: "final", period_label: "FINAL", clock: null })} />);
    expect(screen.queryByTestId("live-clock")).toBeNull();
  });

  it("never highlights the leader during a game", () => {
    render(<StoryCard {...sample("live")} live={view()} />);
    const board = screen.getByTestId("live-scoreboard");
    expect(within(board).getByText("78")).toHaveClass("text-text");
    expect(within(board).getByText("74")).toHaveClass("text-text");
  });

  it("edge states: stale, hasn't played yet, not playing", () => {
    const { rerender } = render(<StoryCard {...sample("live")} live={view({}, {}, P, NOW + 300_000)} />);
    expect(screen.getByTestId("live-stale")).toHaveTextContent("Updated 9:42 PM");
    rerender(<StoryCard {...sample("live")} live={view({}, {}, null)} />);
    expect(screen.getByTestId("live-note")).toHaveTextContent("Hasn't played yet");
    rerender(<StoryCard {...sample("live")} live={view({ isOut: true }, {}, null)} />);
    expect(screen.getByTestId("live-note")).toHaveTextContent("Not playing");
  });

  it("the meter: zone by pick side, team fill, knob snapped to the end once the line is reached; hidden from screen readers", () => {
    const { rerender } = render(<StoryCard {...sample("live")} live={view()} />);
    expect(screen.getByTestId("live-meter-zone").style.background).toBe("var(--win)");
    expect(parseFloat(screen.getByTestId("live-meter-fill").style.width)).toBeCloseTo((18 / 25) * LINE_AT * 100);
    expect(screen.getByTestId("live-meter").closest("[aria-hidden=true]")).not.toBeNull();
    rerender(<StoryCard {...sample("live")} live={view({ side: "no" }, {}, { ...P, points: 40 })} />);
    expect(screen.getByTestId("live-meter-zone").style.background).toBe("var(--loss)");
    expect(screen.getByTestId("live-meter-knob").style.left).toContain("100%");
    expect(parseFloat(screen.getByTestId("live-meter-fill").style.width)).toBeCloseTo(LINE_AT * 100);
  });
});

describe("liveSummary", () => {
  it("reads breaks, overtime and final in words", () => {
    expect(liveSummary(view({}, { period_label: "END Q3", phase: "break" }), "X")).toContain("end of the third quarter");
    expect(liveSummary(view({}, { period_label: "2OT" }), "X")).toContain("6:20 left in double overtime");
    expect(liveSummary(view({}, { clock: null }), "X")).toContain("NYK 78, third quarter.");
    expect(liveSummary(view({}, { clock: "45.3", period_label: "Q4" }), "X")).toContain("45.3 seconds left in the fourth quarter");
    expect(liveSummary(view({}, { period_label: "HALF", phase: "break" }), "X")).toContain("halftime");
    expect(liveSummary(view({}, { phase: "final", period_label: "FINAL" }), "X")).toMatch(/NYK 78, final\. X 18 of 25 points\.$/);
  });
});

describe("hasStatsSide (what flag_exposure is logged from)", () => {
  it("is true only after tip-off with stats", () => {
    expect(hasStatsSide("live", view())).toBe(true);
    expect(hasStatsSide("won", view())).toBe(true);
    expect(hasStatsSide("open", view())).toBe(false);
    expect(hasStatsSide("picked", view())).toBe(false);
    expect(hasStatsSide("live", null)).toBe(false);
  });
});
