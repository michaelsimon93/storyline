import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PickButtons } from "@/components/storyline/PickButtons";

describe("PickButtons", () => {
  it("open: both enabled, price first, and a click reports the side", async () => {
    const onPick = vi.fn();
    render(<PickButtons yesCents={58} noCents={42} onPick={onPick} />);
    await userEvent.click(screen.getByRole("button", { name: /58%\s*YES/ }));
    expect(onPick).toHaveBeenCalledWith("yes");
    expect(screen.getByRole("button", { name: /42%\s*NO/ })).toBeEnabled();
  });

  it("picked: both really disabled, the chosen side is aria-pressed, clicks do nothing", async () => {
    const onPick = vi.fn();
    render(<PickButtons yesCents={58} noCents={42} picked="no" onPick={onPick} />);
    const no = screen.getByRole("button", { name: /NO/ });
    expect(no).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /YES/ })).toHaveAttribute("aria-pressed", "false");
    expect(no).toBeDisabled();
    expect(screen.getByRole("button", { name: /YES/ })).toBeDisabled();
    await userEvent.click(no);
    expect(onPick).not.toHaveBeenCalled();
  });

  it("dimmed and disabled are actually disabled", () => {
    for (const mode of ["dimmed", "disabled"] as const) {
      const { unmount } = render(<PickButtons yesCents={58} noCents={42} mode={mode} />);
      screen.getAllByRole("button").forEach((b) => expect(b).toBeDisabled());
      unmount();
    }
  });

  it("each side's width follows its own price, and a missing price shows a dash", () => {
    const { rerender } = render(<PickButtons yesCents={70} noCents={30} />);
    const [yes, no] = screen.getAllByRole("button");
    expect(yes.style.flexGrow).toBe("70");
    expect(no.style.flexGrow).toBe("30");
    rerender(<PickButtons yesCents={null} noCents={null} mode="disabled" />);
    expect(screen.getAllByText("—")).toHaveLength(2);
  });

  it("never makes a side narrower than its content, so a lopsided price can't cut off the label (STO-185)", () => {
    render(<PickButtons yesCents={24} noCents={79} picked="yes" />);
    screen.getAllByRole("button").forEach((b) => {
      expect(b.className).toContain("min-w-fit");
      expect(b.className).not.toContain("min-w-0");
    });
  });

  it("marks the pick with the fill and aria-pressed alone: no ✓", () => {
    render(<PickButtons yesCents={24} noCents={79} picked="yes" />);
    screen.getAllByRole("button").forEach((b) => expect(b.textContent).not.toContain("✓"));
    expect(screen.getByRole("button", { name: /24%\s*YES/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /79%\s*NO/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("doesn't clip its buttons, so the focus ring shows (design.md §7)", () => {
    const { container } = render(<PickButtons yesCents={58} noCents={42} />);
    expect(container.firstElementChild!.className).not.toContain("overflow-hidden");
  });

  it("the picked label is large text, because small text on --yes/--no fails contrast (§7)", () => {
    render(<PickButtons yesCents={58} noCents={42} picked="yes" />);
    expect(screen.getByText("YES").className).toContain("text-[19px]");
    expect(screen.getByText("NO").className).toContain("text-[15px]");
  });

  it("final cards can hide prices", () => {
    render(<PickButtons yesCents={58} noCents={42} mode="disabled" showPrices={false} />);
    expect(screen.queryByText("58%")).toBeNull();
  });
});
