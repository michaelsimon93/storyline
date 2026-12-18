import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClaimModal } from "@/components/storyline/ClaimModal";

const WHEEL = [500, 1000, 1500, 2500, 5000, 10000];
const wheel = () => document.querySelector<HTMLElement>("[data-slot=spin-wheel]")!;
const turn = () => wheel().querySelector<SVGGElement>("svg > g")!.style;

afterEach(() => {
  document.documentElement.style.removeProperty("--motion-spin");
  vi.useRealTimers();
});

describe("ClaimModal: the daily spin", () => {
  it("ready: the wheel shows every amount, the fixed strings, no hint and no clock time", () => {
    render(<ClaimModal open onOpenChange={() => {}} wheelCents={WHEEL} />);
    const dialog = screen.getByRole("dialog", { name: "Spin for daily reward" });
    for (const label of ["$5", "$10", "$15", "$25", "$50", "$100"]) expect(wheel()).toHaveTextContent(label);
    expect(screen.getByRole("button", { name: "Spin" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Not now" })).toBeInTheDocument();
    expect(wheel()).toHaveAttribute("aria-hidden", "true"); // the Spin button is the accessible way in
    expect(dialog.textContent).not.toMatch(/\d\s?(AM|PM)/i);
  });

  it("Spin shows the server's amount, not one the screen picked, then Done finishes with it", async () => {
    const onSpin = vi.fn(async () => 2500), onDone = vi.fn();
    render(<ClaimModal open onOpenChange={() => {}} wheelCents={WHEEL} onSpin={onSpin} onDone={onDone} />);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    expect(screen.getByRole("dialog", { name: "You won $25!" })).toBeInTheDocument();
    expect(screen.getByText("Come back tomorrow for another.")).toBeInTheDocument();
    expect(wheel().querySelector('path[fill="var(--reward)"] + text')).toHaveTextContent("$25"); // landed on a $25
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus(); // focus follows to the result screen
    expect(screen.getByRole("heading", { name: "You won $25!" })).toHaveAttribute("aria-live", "polite");
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onDone).toHaveBeenCalledWith(2500);
    expect(onSpin).toHaveBeenCalledOnce();
  });

  it("a flick on the wheel spins too; a tap on it doesn't", async () => {
    const onSpin = vi.fn(async () => 500);
    render(<ClaimModal open onOpenChange={() => {}} wheelCents={WHEEL} onSpin={onSpin} />);
    const pointer = (type: string, x: number) => wheel().dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 0 }));
    await act(async () => { pointer("pointerdown", 0); pointer("pointerup", 4); });
    expect(onSpin).not.toHaveBeenCalled();
    await act(async () => { pointer("pointerdown", 0); pointer("pointerup", 80); });
    expect(onSpin).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog", { name: "You won $5!" })).toBeInTheDocument();
  });

  it("turns for --motion-spin, then shows the result; Spin can't be pressed twice meanwhile", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    document.documentElement.style.setProperty("--motion-spin", "5000ms");
    const onSpin = vi.fn(async () => 10000);
    render(<ClaimModal open onOpenChange={() => {}} wheelCents={WHEEL} onSpin={onSpin} />);
    await act(async () => screen.getByRole("button", { name: "Spin" }).click());
    expect(turn().transition).toContain("5000ms");
    expect(screen.getByRole("button", { name: "Spin" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Not now" })).toBeDisabled();
    await act(async () => vi.advanceTimersByTime(5000));
    expect(screen.getByRole("dialog", { name: "You won $100!" })).toBeInTheDocument();
    expect(onSpin).toHaveBeenCalledOnce();
  });

  it("under reduced motion the wheel doesn't turn: the result just appears", async () => {
    document.documentElement.style.setProperty("--motion-spin", "5000ms");
    const mm = vi.spyOn(window, "matchMedia").mockImplementation(
      (q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    );
    render(<ClaimModal open onOpenChange={() => {}} wheelCents={WHEEL} onSpin={async () => 1500} />);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    expect(turn().transition).toBe("none");
    expect(screen.getByRole("dialog", { name: "You won $15!" })).toBeInTheDocument();
    mm.mockRestore();
  });

  it("nothing paid (failed or taken elsewhere): back to ready, nothing won", async () => {
    render(<ClaimModal open onOpenChange={() => {}} wheelCents={WHEEL} onSpin={async () => null} />);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    expect(screen.getByRole("dialog", { name: "Spin for daily reward" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Spin" })).toBeEnabled();
  });

  it("closing before spinning is Not now; closing on the result is Done (the money is already paid)", async () => {
    const onDismiss = vi.fn(), onDone = vi.fn(), onOpenChange = vi.fn();
    const { unmount } = render(<ClaimModal open onOpenChange={onOpenChange} wheelCents={WHEEL} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    await userEvent.keyboard("{Escape}");
    expect(onDismiss).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    unmount();
    render(<ClaimModal open onOpenChange={() => {}} wheelCents={WHEEL} onSpin={async () => 1000} onDone={onDone} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    await userEvent.keyboard("{Escape}");
    expect(onDone).toHaveBeenCalledWith(1000);
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });
});
