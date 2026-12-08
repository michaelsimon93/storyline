import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EndCard } from "@/components/storyline/EndCard";

const shortcuts = ["a", "b", "c", "d", "e"].map((id, i) => ({ id, name: `Player ${id}`, line: "25+ PTS", position: i + 2 }));

describe("EndCard", () => {
  it("some unseen: shows the count, at most 3 shortcuts, then +N more", () => {
    render(<EndCard variant="some-unseen" total={10} unseenCount={5} shortcuts={shortcuts} />);
    expect(screen.getByRole("heading", { name: "5 storylines left" })).toBeInTheDocument();
    expect(screen.getByText("You swiped past these. Tap one to jump back.")).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(screen.getByText("+2 more")).toBeInTheDocument();
  });

  it("some unseen: one left reads singular, with no '+N more'", () => {
    render(<EndCard variant="some-unseen" total={10} unseenCount={1} shortcuts={shortcuts.slice(0, 1)} />);
    expect(screen.getByRole("heading", { name: "1 storyline left" })).toBeInTheDocument();
    expect(screen.queryByText(/\+\d+ more/)).toBeNull();
  });

  it("a shortcut shows the player, its slot number and the line; a long name truncates", () => {
    render(<EndCard variant="some-unseen" total={10} unseenCount={1} shortcuts={[{ id: "a", name: "Shai Gilgeous-Alexander", line: "30+ PTS", position: 7 }]} />);
    expect(screen.getByText("Shai Gilgeous-Alexander").className).toContain("truncate");
    expect(screen.getByText("#7 · 30+ PTS")).toBeInTheDocument();
    // The accessible name includes the slot number the row shows (label in name, design.md §7).
    expect(screen.getByRole("button", { name: /Shai Gilgeous-Alexander\s*#7 · 30\+ PTS/ })).toBeInTheDocument();
  });

  it("a shortcut reports which story to open", async () => {
    const onSelect = vi.fn();
    render(<EndCard variant="some-unseen" total={10} unseenCount={5} shortcuts={shortcuts} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: /Player b/ }));
    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("all seen: caught up, picks out of the total, If all hit, and Track my picks", async () => {
    const onTrack = vi.fn();
    render(<EndCard variant="all-seen" total={10} picksToday={4} ifAllHitCents={4120} onTrack={onTrack} />);
    expect(screen.getByRole("heading", { name: "All caught up" })).toBeInTheDocument();
    expect(screen.getByText("You've seen all 10 storylines. New ones drop tomorrow morning.")).toBeInTheDocument();
    expect(screen.getByText("4 of 10")).toBeInTheDocument();
    expect(screen.getByText("$41.20")).toBeInTheDocument();
    const track = screen.getByRole("button", { name: "Track my picks" });
    // A regular CTA is never gold (design.md §2): Track my picks is the primary blue button.
    expect(track.className).toContain("bg-yes");
    expect(track.className).not.toContain("bg-reward");
    await userEvent.click(track);
    expect(onTrack).toHaveBeenCalledOnce();
  });

  it("each variant has its own icon, and one card reads singular", () => {
    const { container, rerender } = render(<EndCard variant="all-seen" total={1} picksToday={1} ifAllHitCents={100} />);
    expect(container.querySelector("[data-icon=check]")).not.toBeNull();
    expect(screen.getByText("You've seen today's storyline. New ones drop tomorrow morning.")).toBeInTheDocument();
    rerender(<EndCard variant="some-unseen" total={10} unseenCount={1} shortcuts={shortcuts.slice(0, 1)} />);
    expect(container.querySelector("[data-icon=stack]")).not.toBeNull();
  });

  it("both variants tell you the loop restarts at #1", () => {
    const { rerender } = render(<EndCard variant="all-seen" total={10} picksToday={0} ifAllHitCents={0} />);
    expect(screen.getByText("Swipe to start over from #1")).toBeInTheDocument();
    rerender(<EndCard variant="some-unseen" total={10} unseenCount={2} shortcuts={shortcuts.slice(0, 2)} />);
    expect(screen.getByText("Swipe to start over from #1")).toBeInTheDocument();
  });
});
