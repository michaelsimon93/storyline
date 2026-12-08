import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { lastNameOf } from "@/components/storyline/PlayerArt";
import { StoryTicker, loopOffset, type TickerStory } from "@/components/storyline/StoryTicker";

const story = (n: number, over: Partial<TickerStory> = {}): TickerStory => ({
  id: `c${n}`, playerName: `Jay Player${n}`, lineLabel: `${n}+ PTS`, jerseyNumber: String(n),
  primaryColor: "#007A33", secondaryColor: "#BA9653", pick: null, skipped: false, ...over,
});
const offsets = () => screen.getAllByRole("button", { hidden: true }).map((b) => Number(b.dataset.offset));

describe("loopOffset", () => {
  it("measures the short way round the loop, so the end slot sits just left of the first", () => {
    expect(loopOffset(0, 0, 11)).toBe(0);
    expect(loopOffset(10, 0, 11)).toBe(-1); // Wrap up, left of #1
    expect(loopOffset(0, 10, 11)).toBe(1); // #1, right of Wrap up
    expect(loopOffset(9, 1, 11)).toBe(-3);
    expect(loopOffset(6, 0, 11)).toBe(-5);
    expect(loopOffset(5, 0, 11)).toBe(5);
  });
});

describe("StoryTicker", () => {
  it("has one chip per story plus Wrap up, centred on the active slot, with Wrap up left of #1", () => {
    render(<StoryTicker stories={[1, 2, 3, 4].map((n) => story(n))} active={0} onSelect={() => {}} />);
    expect(offsets()).toEqual([0, 1, 2, -2, -1]);
    expect(screen.getByRole("button", { name: /^Player1/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Wrap up" })).not.toHaveAttribute("aria-current");
  });

  it("says the pick and the skip in words, not only by color", () => {
    render(<StoryTicker stories={[story(1, { pick: "yes" }), story(2, { pick: "no" }), story(3, { skipped: true }), story(4)]} active={3} onSelect={() => {}} />);
    expect(screen.getByRole("button", { name: "Player1, 1+ PTS, picked YES" })).toHaveTextContent("Y");
    expect(screen.getByRole("button", { name: "Player2, 2+ PTS, picked NO" })).toHaveTextContent("N");
    expect(screen.getByRole("button", { name: "Player3, 3+ PTS, skipped" }).className).toContain("opacity-55");
    expect(screen.getByRole("button", { name: "Player4, 4+ PTS, open" })).toHaveAttribute("aria-current", "true");
  });

  it("keeps chips that are off screen out of the tab order and away from screen readers", () => {
    render(<StoryTicker stories={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => story(n))} active={0} onSelect={() => {}} />);
    const far = screen.getAllByRole("button", { hidden: true })[4]; // Player5, 4 slots away
    expect(far.getAttribute("aria-label")).toMatch(/^Player5/);
    expect(far).toHaveAttribute("tabindex", "-1");
    expect(far).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("button", { name: /^Player5/ })).toBeNull();
  });

  it("a tap reports the chip's slot", () => {
    const onSelect = vi.fn();
    render(<StoryTicker stories={[1, 2, 3].map((n) => story(n))} active={0} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Wrap up" }));
    expect(onSelect).toHaveBeenCalledWith(3);
  });
});

describe("lastNameOf", () => {
  it("skips suffixes", () => {
    expect(lastNameOf("Jaren Jackson Jr.")).toBe("Jackson");
    expect(lastNameOf("Gary Payton II")).toBe("Payton");
    expect(lastNameOf("Shai Gilgeous-Alexander")).toBe("Gilgeous-Alexander");
    expect(lastNameOf("Nene")).toBe("Nene");
  });
});
