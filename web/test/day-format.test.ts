import { describe, expect, it } from "vitest";
import { formatDay } from "@/lib/day-format";

describe("formatDay", () => {
  it("reads the storyline day as a plain date, with no timezone shift", () => {
    expect(formatDay("2026-12-07")).toBe("MON, DEC 7");
    expect(formatDay("2026-01-01")).toBe("THU, JAN 1");
  });
  it("returns nothing for a value that isn't a date", () => {
    expect(formatDay("tomorrow")).toBe("");
  });
});
