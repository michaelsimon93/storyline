import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState, isChristmasEve } from "@/components/storyline/EmptyState";

describe("EmptyState (design.md §3)", () => {
  it("waiting: headline plus today's slate", () => {
    render(<EmptyState variant="waiting" slateLine="9 games tonight · first game 7:00 PM" />);
    expect(screen.getByRole("heading", { name: "Today's storylines are on the way" })).toBeInTheDocument();
    expect(screen.getByText("9 games tonight · first game 7:00 PM")).toBeInTheDocument();
  });
  it("waiting without a slate still has a line, and never names a publish time (the schedule moves, STO-194)", () => {
    const { container } = render(<EmptyState variant="waiting" />);
    expect(screen.getByText("Fresh stories drop every morning. Check back soon.")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\d\s*(AM|PM)/i);
  });
  it("running late and no games each say their own thing; only running late offers open picks", () => {
    const { unmount } = render(<EmptyState variant="running-late" />);
    expect(screen.getByRole("heading", { name: "Today's storylines are running late" })).toBeInTheDocument();
    expect(screen.getByText(/We're still picking tonight's best stories/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See my open picks" })).toHaveAttribute("href", "/picks");
    unmount();
    render(<EmptyState variant="no-games" />);
    expect(screen.getByRole("heading", { name: "No games today" })).toBeInTheDocument();
    expect(screen.getByText("Back tomorrow.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "See my open picks" })).not.toBeInTheDocument();
  });
  it("Christmas Eve: the holiday copy, a gold-starred tree tile and still snow, hidden from screen readers (STO-246)", () => {
    const { container } = render(<EmptyState variant="christmas-eve" />);
    expect(screen.getByRole("heading", { name: "No games, just eggnog" })).toBeInTheDocument();
    expect(screen.getByText(/under the tree in the morning\. Merry Christmas Eve!$/)).toBeInTheDocument();
    expect(screen.getByTestId("snow")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector(".text-holiday")).not.toBeNull();
    expect(container.querySelector(".animate-reward-pulse, [class*='animate-']")).toBeNull();
  });
  it("the other empty states have no snow or holiday tile", () => {
    const { container } = render(<EmptyState variant="no-games" />);
    expect(screen.queryByTestId("snow")).not.toBeInTheDocument();
    expect(container.querySelector(".text-holiday")).toBeNull();
  });
  it("isChristmasEve matches Dec 24 of any year and nothing else", () => {
    expect(isChristmasEve("2026-12-24")).toBe(true);
    expect(isChristmasEve("2031-12-24")).toBe(true);
    expect(isChristmasEve("2026-12-25")).toBe(false);
    expect(isChristmasEve("2026-12-23")).toBe(false);
    expect(isChristmasEve("2026-01-24")).toBe(false);
  });
});
