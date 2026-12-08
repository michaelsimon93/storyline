import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "@/components/storyline/EmptyState";

describe("EmptyState (design.md §3)", () => {
  it("waiting: headline plus today's slate, and the claim box slot", () => {
    render(<EmptyState variant="waiting" slateLine="9 games tonight · first game 7:00 PM"><button>Collect $10</button></EmptyState>);
    expect(screen.getByRole("heading", { name: "Today's storylines are on the way" })).toBeInTheDocument();
    expect(screen.getByText("9 games tonight · first game 7:00 PM")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collect $10" })).toBeInTheDocument();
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
});
