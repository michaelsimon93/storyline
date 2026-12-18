import { describe, expect, it } from "vitest";
import { landingRotation, sliceAt, wheelLayout } from "@/lib/spin";

const BASE = [500, 1000, 1500, 2500, 5000, 10000];

describe("wheelLayout", () => {
  it("lays the six amounts out as designed: every amount shows, $5 and $10 three times, no equal neighbors", () => {
    const layout = wheelLayout([...BASE].reverse());
    expect(layout).toEqual([500, 1000, 1500, 500, 2500, 1000, 500, 10000, 1000, 5000]);
    expect(new Set(layout)).toEqual(new Set(BASE));
    layout.forEach((a, i) => expect(a).not.toBe(layout[(i + 1) % layout.length]));
  });

  it("any other number of amounts gets one slice each, so retuned odds never leave an amount off the wheel", () => {
    expect(wheelLayout([2500, 500, 1000])).toEqual([500, 1000, 2500]);
    expect(wheelLayout([2500])).toEqual([2500]);
  });
});

describe("landingRotation", () => {
  const layout = wheelLayout(BASE);

  it("always lands the pointer on a slice showing the server's amount, from any start and any random draw", () => {
    for (const amount of BASE) {
      for (const from of [0, 17, 359, 1800 + 123, -40]) {
        for (const r of [0, 0.25, 0.5, 0.75, 0.9999]) {
          const to = landingRotation(layout, amount, from, { random: () => r })!;
          expect(layout[sliceAt(layout.length, to)]).toBe(amount);
          expect(to - from).toBeGreaterThanOrEqual(5 * 360); // always forward, at least five full turns
          expect(to - from).toBeLessThan(6 * 360);
        }
      }
    }
  });

  it("returns null when the amount isn't on the wheel, instead of landing on the wrong one", () => {
    expect(landingRotation(layout, 700, 0)).toBeNull();
  });
});
