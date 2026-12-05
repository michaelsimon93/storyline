import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EndCard } from "@/components/storyline/EndCard";

const shortcuts = ["a", "b", "c", "d", "e"].map((id) => ({ id, label: `Story ${id}` }));

describe("EndCard", () => {
  it("some unseen: shows the count, at most 3 shortcuts, then +N more", () => {
    render(<EndCard variant="some-unseen" unseenCount={5} shortcuts={shortcuts} />);
    expect(screen.getByRole("heading", { name: "5 storylines left" })).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(screen.getByText("+2 more")).toBeInTheDocument();
  });

  it("some unseen: one left reads singular, with no '+N more'", () => {
    render(<EndCard variant="some-unseen" unseenCount={1} shortcuts={shortcuts.slice(0, 1)} />);
    expect(screen.getByRole("heading", { name: "1 storyline left" })).toBeInTheDocument();
    expect(screen.queryByText(/more/)).toBeNull();
  });

  it("a long shortcut label truncates instead of overflowing", () => {
    render(<EndCard variant="some-unseen" unseenCount={1} shortcuts={[{ id: "a", label: "Shai Gilgeous-Alexander 30+ PTS" }]} />);
    expect(screen.getByText("Shai Gilgeous-Alexander 30+ PTS").className).toContain("truncate");
  });

  it("a shortcut reports which story to open", async () => {
    const onSelect = vi.fn();
    render(<EndCard variant="some-unseen" unseenCount={5} shortcuts={shortcuts} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: "Story b" }));
    expect(onSelect).toHaveBeenCalledWith("b");
  });

  it("all seen: caught up, two tiles, and Track my picks", async () => {
    const onTrack = vi.fn();
    render(<EndCard variant="all-seen" picksToday={4} ifAllHitCents={4120} onTrack={onTrack} />);
    expect(screen.getByRole("heading", { name: "All caught up" })).toBeInTheDocument();
    expect(screen.getByText("$41.20")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Track my picks" }));
    expect(onTrack).toHaveBeenCalledOnce();
  });
});
