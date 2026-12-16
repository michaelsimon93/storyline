import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Leaderboard } from "@/components/storyline/Leaderboard";
import type { LeaderRow } from "@/lib/leaderboard";

const row = (rank: number, display_name: string, return_cents: number, over: Partial<LeaderRow> = {}): LeaderRow => ({
  rank, display_name, return_cents, is_me: false, behind_rank: null, behind_cents: null, ...over,
});
const board: LeaderRow[] = [
  row(1, "BuzzerBeater", 4218),
  row(2, "Hoopz_Kid", 3140),
  row(3, "MikeTheSixth", 2795),
  row(4, "dimes_only", 1962),
  row(5, "SwishFan482", -362, { is_me: true, behind_rank: 4, behind_cents: 2324 }),
];

describe("Leaderboard (STO-236)", () => {
  it("puts the top three on the podium in rank order and the rest in the list", () => {
    render(<Leaderboard rows={board} name="SwishFan482" />);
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
    render(<Leaderboard rows={board} name="SwishFan482" />);
    expect(screen.getByText("+$42.18").className).toMatch(/text-win/);
    const mine = within(screen.getByRole("list", { name: "More leaders" })).getByText("−$3.62");
    expect(mine.className).toMatch(/text-loss/);
  });

  it("pins your row with how far you are behind the next rank up", () => {
    render(<Leaderboard rows={board} name="SwishFan482" />);
    const pinned = screen.getByRole("region", { name: "Your rank" });
    expect(pinned).toHaveTextContent("Rank 5");
    expect(pinned).toHaveTextContent("$23.24 behind #4");
    expect(pinned).toHaveTextContent("−$3.62");
  });

  it("says Top of the board when you're #1", () => {
    render(<Leaderboard rows={[row(1, "SwishFan482", 500, { is_me: true })]} name="SwishFan482" />);
    expect(screen.getByRole("region", { name: "Your rank" })).toHaveTextContent("Top of the board");
  });

  it("tells you how to get on the board when you're not on it yet, with no amount", () => {
    render(<Leaderboard rows={board.slice(0, 4)} name="NewFan" />);
    const pinned = screen.getByRole("region", { name: "Your rank" });
    expect(pinned).toHaveTextContent("Not ranked yet");
    expect(pinned).toHaveTextContent("You join the board once a pick wins or loses");
    expect(pinned).not.toHaveTextContent("$");
  });

  it("shows No leaders yet and a way to Stories when nobody has a settled pick, with no pinned row", () => {
    render(<Leaderboard rows={[]} name="SwishFan482" />);
    // The header owns the <h1> (STO-172).
    expect(screen.getByRole("heading", { level: 2, name: "No leaders yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open today's stories" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("region", { name: "Your rank" })).toBeNull();
  });

  it("opens Return by default; Wins and Volume say coming soon", () => {
    render(<Leaderboard rows={board} name="SwishFan482" />);
    expect(screen.getByRole("tab", { name: "Return" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: "Wins" }));
    expect(screen.getByRole("tab", { name: "Wins" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { level: 2, name: "Wins coming soon" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Your rank" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "Volume" }));
    expect(screen.getByRole("heading", { level: 2, name: "Volume coming soon" })).toBeInTheDocument();
    // Gold is reserved (design.md §2): the button stays the primary --yes CTA.
    expect(screen.getByRole("link", { name: "Open today's stories" }).className).not.toMatch(/reward/);
  });

  it("gives a tie for #2 two silver rings", () => {
    render(<Leaderboard rows={[row(1, "Aaaa", 900), row(2, "Bbbb", 500), row(2, "Cccc", 500)]} name="Aaaa" />);
    const rings = within(screen.getByRole("list", { name: "Top three" })).getAllByText(/^(AA|BB|CC)$/);
    expect(rings.map((r) => r.className.match(/border-(reward|medal-silver|medal-bronze)/)?.[1])).toEqual(["reward", "medal-silver", "medal-silver"]);
  });
});

describe("Leaderboard tabs keyboard (design.md §7)", () => {
  it("has one tab stop and moves between tabs with the arrow keys, Home and End", () => {
    render(<Leaderboard rows={board} name="SwishFan482" />);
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
