import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Leaderboard } from "@/components/storyline/Leaderboard";
import type { Boards, LeaderRow } from "@/lib/leaderboard";

const row = (rank: number, display_name: string, value: number, over: Partial<LeaderRow> = {}): LeaderRow => ({
  rank, display_name, value, is_me: false, behind_rank: null, behind_value: null, ...over,
});
const board: LeaderRow[] = [
  row(1, "BuzzerBeater", 4218),
  row(2, "Hoopz_Kid", 3140),
  row(3, "MikeTheSixth", 2795),
  row(4, "dimes_only", 1962),
  row(5, "SwishFan482", -362, { is_me: true, behind_rank: 4, behind_value: 2324 }),
];
const wins: LeaderRow[] = [
  row(1, "Hoopz_Kid", 12),
  row(2, "BuzzerBeater", 9),
  row(2, "MikeTheSixth", 9),
  row(4, "dimes_only", 7),
  row(5, "SwishFan482", 1, { is_me: true, behind_rank: 4, behind_value: 6 }),
];
const volume: LeaderRow[] = [
  row(1, "BuzzerBeater", 184500),
  row(2, "Hoopz_Kid", 42000),
  row(3, "SwishFan482", 9000, { is_me: true, behind_rank: 2, behind_value: 33000 }),
  row(4, "MikeTheSixth", 2500),
];
/** Return-only boards, as most tests look at Return. */
const only = (rows: LeaderRow[]): Boards => ({ return: rows, wins: [], volume: [] });

describe("Leaderboard (STO-236)", () => {
  it("puts the top three on the podium in rank order and the rest in the list", () => {
    render(<Leaderboard boards={{ return: board, wins, volume }} name="SwishFan482" />);
    const podium = within(screen.getByRole("list", { name: "Top three" })).getAllByRole("listitem");
    // DOM order stays 1, 2, 3 for screen readers; CSS order only moves #1 to the middle.
    expect(podium.map((li) => li.textContent)).toEqual([
      expect.stringContaining("BuzzerBeater"), expect.stringContaining("Hoopz_Kid"), expect.stringContaining("MikeTheSixth"),
    ]);
    expect(podium.map((li) => li.style.order)).toEqual(["1", "0", "2"]);
    const rest = within(screen.getByRole("list", { name: "More leaders" })).getAllByRole("listitem");
    expect(rest.map((li) => li.textContent)).toEqual(["Rank 4DIdimes_only+$19.62", "Rank 5SWSwishFan482 (you)−$3.62"]);
  });

  it("shows Return signed and colored like the Picks tab: + in --win, − in --loss", () => {
    render(<Leaderboard boards={{ return: board, wins, volume }} name="SwishFan482" />);
    expect(screen.getByText("+$42.18").className).toMatch(/text-win/);
    const mine = within(screen.getByRole("list", { name: "More leaders" })).getByText("−$3.62");
    expect(mine.className).toMatch(/text-loss/);
  });

  it("pins your row with how far you are behind the next rank up", () => {
    render(<Leaderboard boards={{ return: board, wins, volume }} name="SwishFan482" />);
    const pinned = screen.getByRole("region", { name: "Your rank" });
    expect(pinned).toHaveTextContent("Rank 5");
    expect(pinned).toHaveTextContent("$23.24 behind #4");
    expect(pinned).toHaveTextContent("−$3.62");
  });

  it("says Top of the board when you're #1", () => {
    render(<Leaderboard boards={only([row(1, "SwishFan482", 500, { is_me: true })])} name="SwishFan482" />);
    expect(screen.getByRole("region", { name: "Your rank" })).toHaveTextContent("Top of the board");
  });

  it("tells you how to get on the board when you're not on it yet, with no amount", () => {
    render(<Leaderboard boards={only(board.slice(0, 4))} name="NewFan" />);
    const pinned = screen.getByRole("region", { name: "Your rank" });
    expect(pinned).toHaveTextContent("Not ranked yet");
    expect(pinned).toHaveTextContent("You join the board once a pick wins or loses");
    expect(pinned).not.toHaveTextContent("$");
  });

  it("shows No leaders yet and a way to Stories when nobody has a settled pick, with no pinned row", () => {
    render(<Leaderboard boards={only([])} name="SwishFan482" />);
    // The header owns the <h1> (STO-172).
    expect(screen.getByRole("heading", { level: 2, name: "No leaders yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open today's stories" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("region", { name: "Your rank" })).toBeNull();
  });

  it("opens Return by default", () => {
    render(<Leaderboard boards={{ return: board, wins, volume }} name="SwishFan482" />);
    expect(screen.getByRole("tab", { name: "Return" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("region", { name: "Your rank" })).toHaveTextContent("−$3.62");
  });

  it("Wins ranks by a bare count in --text, ties shown as the SQL ranked them, gap in wins", () => {
    render(<Leaderboard boards={{ return: board, wins, volume }} name="SwishFan482" />);
    fireEvent.click(screen.getByRole("tab", { name: "Wins" }));
    expect(screen.getByRole("tab", { name: "Wins" })).toHaveAttribute("aria-selected", "true");
    const podium = within(screen.getByRole("list", { name: "Top three" })).getAllByRole("listitem");
    expect(podium.map((li) => li.textContent)).toEqual([
      expect.stringContaining("Hoopz_Kid12 wins"), expect.stringContaining("Rank 2"), expect.stringContaining("Rank 2"),
    ]);
    const count = within(podium[0]).getByText("12");
    expect(count.className).toMatch(/text-text/);
    expect(count.className).not.toMatch(/text-win|text-loss/);
    const pinned = screen.getByRole("region", { name: "Your rank" });
    expect(pinned).toHaveTextContent("6 wins behind #4");
    expect(pinned).toHaveTextContent("1 win");
  });

  it("Volume ranks by compact money in --text, gap in money", () => {
    render(<Leaderboard boards={{ return: board, wins, volume }} name="SwishFan482" />);
    fireEvent.click(screen.getByRole("tab", { name: "Volume" }));
    expect(screen.getByText("$1.8K").className).toMatch(/text-text/);
    const pinned = screen.getByRole("region", { name: "Your rank" });
    expect(pinned).toHaveTextContent("Rank 3");
    expect(pinned).toHaveTextContent("$330.00 behind #2");
    expect(pinned).toHaveTextContent("$90");
    expect(pinned).not.toHaveTextContent("+");
  });

  it("says one win, not one wins, in the gap", () => {
    render(<Leaderboard boards={{ return: [], wins: [row(1, "Aaaa", 3), row(2, "SwishFan482", 2, { is_me: true, behind_rank: 1, behind_value: 1 })], volume: [] }} name="SwishFan482" />);
    fireEvent.click(screen.getByRole("tab", { name: "Wins" }));
    expect(screen.getByRole("region", { name: "Your rank" })).toHaveTextContent("1 win behind #1");
  });

  it("gives a tie for #2 two silver rings", () => {
    render(<Leaderboard boards={only([row(1, "Aaaa", 900), row(2, "Bbbb", 500), row(2, "Cccc", 500)])} name="Aaaa" />);
    const rings = within(screen.getByRole("list", { name: "Top three" })).getAllByText(/^(AA|BB|CC)$/);
    expect(rings.map((r) => r.className.match(/border-(reward|medal-silver|medal-bronze)/)?.[1])).toEqual(["reward", "medal-silver", "medal-silver"]);
  });
});

describe("Leaderboard tabs keyboard (design.md §7)", () => {
  it("has one tab stop and moves between tabs with the arrow keys, Home and End", () => {
    render(<Leaderboard boards={{ return: board, wins, volume }} name="SwishFan482" />);
    const tab = (name: string) => screen.getByRole("tab", { name });
    expect([tab("Return"), tab("Wins"), tab("Volume")].map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    // Only the rendered panel is referenced, so aria-controls never points at a missing id.
    expect(tab("Wins")).not.toHaveAttribute("aria-controls");
    expect(document.getElementById(tab("Return").getAttribute("aria-controls")!)).toHaveAttribute("role", "tabpanel");
    fireEvent.keyDown(tab("Return"), { key: "ArrowRight" });
    expect(tab("Wins")).toHaveAttribute("aria-selected", "true");
    expect(tab("Wins")).toHaveFocus();
    fireEvent.keyDown(tab("Wins"), { key: "End" });
    expect(tab("Volume")).toHaveFocus();
    fireEvent.keyDown(tab("Volume"), { key: "ArrowRight" });
    expect(tab("Return")).toHaveAttribute("aria-selected", "true");
    fireEvent.keyDown(tab("Return"), { key: "ArrowLeft" });
    expect(tab("Volume")).toHaveFocus();
  });
});
