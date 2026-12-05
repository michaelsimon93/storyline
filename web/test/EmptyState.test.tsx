import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "@/components/storyline/EmptyState";

describe("EmptyState (design.md §3)", () => {
  it("waiting: headline plus today's slate, and the claim box slot", () => {
    render(<EmptyState variant="waiting" slateLine="9 games tonight · first game 7:00 PM"><button>Collect $10</button></EmptyState>);
    expect(screen.getByRole("heading", { name: "Today's storylines drop around 11 AM ET" })).toBeInTheDocument();
    expect(screen.getByText("9 games tonight · first game 7:00 PM")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collect $10" })).toBeInTheDocument();
  });
  it("running late and no games each say their own thing", () => {
    const { unmount } = render(<EmptyState variant="running-late" />);
    expect(screen.getByText("Today's storylines are running late")).toBeInTheDocument();
    expect(screen.getByText("Check back soon. They'll show up here on their own.")).toBeInTheDocument();
    unmount();
    render(<EmptyState variant="no-games" />);
    expect(screen.getByText("No games today")).toBeInTheDocument();
    expect(screen.getByText("Back tomorrow.")).toBeInTheDocument();
  });
});
