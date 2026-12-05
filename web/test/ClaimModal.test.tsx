import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ClaimModal } from "@/components/storyline/ClaimModal";

describe("ClaimModal", () => {
  it("shows the fixed strings with the configured amount, and no clock time", () => {
    render(<ClaimModal open onOpenChange={() => {}} amountCents={1000} />);
    expect(screen.getByRole("dialog", { name: "Your daily $10" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collect $10" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not now" })).toBeInTheDocument();
    expect(screen.getByRole("dialog").textContent).not.toMatch(/\d\s?(AM|PM)/i);
  });

  it("the amount follows the prop, not a constant", () => {
    render(<ClaimModal open onOpenChange={() => {}} amountCents={2500} />);
    expect(screen.getByRole("button", { name: "Collect $25" })).toBeInTheDocument();
  });

  it("Collect and Not now call their handlers; Escape asks to close", async () => {
    const onCollect = vi.fn(), onDismiss = vi.fn(), onOpenChange = vi.fn();
    render(<ClaimModal open onOpenChange={onOpenChange} amountCents={1000} onCollect={onCollect} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole("button", { name: "Collect $10" }));
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(onCollect).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onDismiss).toHaveBeenCalledTimes(2); // Not now, then Escape: closing any way counts as "Not now"
  });
});
