import { describe, expect, it } from "vitest";
import { formatDay, formatGameDate, formatPickedAt, formatSince } from "@/lib/day-format";

describe("formatDay", () => {
  it("reads the storyline day as a plain date, with no timezone shift", () => {
    expect(formatDay("2026-12-07")).toBe("MON, DEC 7");
    expect(formatDay("2026-01-01")).toBe("THU, JAN 1");
  });
  it("returns nothing for a value that isn't a date", () => {
    expect(formatDay("tomorrow")).toBe("");
  });
});

describe("formatSince", () => {
  it("uses the ET date, so a late-evening signup isn't shown as the next day", () => {
    expect(formatSince("2026-11-15T03:30:00Z")).toBe("Nov 14");
    expect(formatSince("2026-11-15T05:30:00Z")).toBe("Nov 15");
  });
  it("returns nothing for a value that isn't a timestamp", () => {
    expect(formatSince("soon")).toBe("");
  });
});

describe("formatGameDate / formatPickedAt (STO-251)", () => {
  it("uses ET, so a night game's UTC date doesn't roll over", () => {
    expect(formatGameDate("2026-12-19T00:30:00Z")).toBe("Fri, Dec 18");
    expect(formatPickedAt("2026-12-19T03:05:00Z")).toBe("Fri, Dec 18 · 10:05 PM ET");
  });
  it("returns nothing for a value that isn't a timestamp", () => {
    expect(formatGameDate("soon")).toBe("");
    expect(formatPickedAt("soon")).toBe("");
  });
});
