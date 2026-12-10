import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RollingAmount, rollColumns } from "@/components/storyline/RollingAmount";

const rolling = (cols: ReturnType<typeof rollColumns>) => cols.map((c) => (c.reel ? `[${c.char}]` : c.char)).join("");

describe("rollColumns", () => {
  it.each([
    ["only the digit that changes rolls", 11183, 12183, "$1[2]1.83"],
    ["a carry rolls the digits it changes; a new leading digit just appears", 9550, 10550, "$1[0]5.50"],
    ["whole-dollar balances", 2000, 3000, "$[3]0"],
  ])("%s", (_why, from, to, shape) => {
    expect(rolling(rollColumns(from, to))).toBe(shape);
  });

  it("each reel makes one full turn from the old digit and lands on the new one", () => {
    const reel = rollColumns(11183, 12183).find((c) => c.reel)!.reel!;
    expect(reel[0]).toBe(1);
    expect(reel.at(-1)).toBe(2);
    expect(reel).toHaveLength(12);
  });
});

describe("RollingAmount", () => {
  afterEach(() => vi.restoreAllMocks());

  it("under reduced motion just shows the new amount and finishes at once", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (q) => ({ matches: q.includes("reduce"), addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList,
    );
    const onDone = vi.fn();
    const { container } = render(<RollingAmount fromCents={11183} toCents={12183} onDone={onDone} />);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(container.querySelector("[data-reel]")).toBeNull();
    expect(container).toHaveTextContent(/^\$121\.83$/);
  });

  it("otherwise builds a reel for the changing digit", () => {
    const { container } = render(<RollingAmount fromCents={11183} toCents={12183} onDone={() => {}} />);
    expect(container.querySelectorAll("[data-reel]")).toHaveLength(1);
    expect(screen.queryByText("$121.83")).toBeNull(); // shown as reels now, not one string
  });
});
