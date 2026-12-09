import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { lastNameOf } from "@/components/storyline/PlayerArt";
import { StoryTicker, loopOffset, type TickerStory } from "@/components/storyline/StoryTicker";

const story = (n: number, over: Partial<TickerStory> = {}): TickerStory => ({
  id: `c${n}`, playerName: `Jay Player${n}`, lineLabel: `${n}+ PTS`, jerseyNumber: String(n), headshotUrl: null,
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
    const yes = screen.getByRole("button", { name: "Player1, 1+ PTS, picked YES" });
    const no = screen.getByRole("button", { name: "Player2, 2+ PTS, picked NO" });
    expect(yes).toHaveTextContent("Y");
    expect(no).toHaveTextContent("N");
    // a swap of the sides' colors must fail too
    expect(yes).toHaveClass("border-yes-text");
    expect(no).toHaveClass("border-no-text");
    expect(yes.lastElementChild).toHaveClass("text-yes-text");
    expect(no.lastElementChild).toHaveClass("text-no-text");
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

  it("a picked chip keeps its YES or NO border when it is the current one", () => {
    render(<StoryTicker stories={[story(1, { pick: "no" }), story(2)]} active={0} onSelect={() => {}} />);
    const chip = screen.getByRole("button", { name: /picked NO/ });
    expect(chip).toHaveAttribute("aria-current", "true");
    expect(chip).toHaveClass("border-no-text");
  });

  it("on a short day, a chip that wraps round the loop jumps instead of sliding across the strip", () => {
    const stories = [1, 2, 3, 4].map((n) => story(n)); // 5 slots: every chip is near the center
    const { rerender } = render(<StoryTicker stories={stories} active={0} onSelect={() => {}} />);
    rerender(<StoryTicker stories={stories} active={1} onSelect={() => {}} />);
    const chips = screen.getAllByRole("button", { hidden: true });
    expect(chips.map((c) => Number(c.dataset.offset))).toEqual([-1, 0, 1, 2, -2]);
    // Player4 went from −2 to +2 (round the loop): no transition. Everything else moved one step and slides.
    expect(chips.filter((c) => c.hasAttribute("data-wrapped")).map((c) => c.getAttribute("aria-label"))).toEqual(["Player4, 4+ PTS, open"]);
    expect(chips[3]).toHaveClass("transition-none");
    expect(chips[1]).not.toHaveClass("transition-none");
  });

  it("a tap reports the chip's slot", () => {
    const onSelect = vi.fn();
    render(<StoryTicker stories={[1, 2, 3].map((n) => story(n))} active={0} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Wrap up" }));
    expect(onSelect).toHaveBeenCalledWith(3);
  });
});

describe("chip disc", () => {
  it("shows the headshot, and the jersey number when there is none or it fails to load", () => {
    render(<StoryTicker stories={[story(1, { headshotUrl: "https://a.example/1.png" }), story(2)]} active={0} onSelect={() => {}} />);
    const [withImage, without] = screen.getAllByRole("button").slice(0, 2).map((b) => b.querySelector("[data-kind]")!);
    expect(withImage).toHaveAttribute("data-kind", "headshot");
    expect(without).toHaveAttribute("data-kind", "number");
    expect(without).toHaveTextContent("2");
    fireEvent.error(withImage.querySelector("img")!);
    expect(withImage).toHaveAttribute("data-kind", "number");
    expect(withImage).toHaveTextContent("1");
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
