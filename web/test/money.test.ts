import { describe, expect, it } from "vitest";
import { formatBalance, formatCompactMoney, formatSignedMoney, formatMoney, formatPct, payoutCents } from "@/lib/money";

describe("payoutCents (design.md §4: round(stake × 100 ÷ price))", () => {
  it.each([
    [58, 862],
    [42, 1190],
    [1, 50000],
    [99, 505],
    [50, 1000],
  ])("$5 at %i%% pays %i cents", (price, cents) => {
    expect(payoutCents(price, 500)).toBe(cents);
  });
});

describe("money formats", () => {
  it("payouts and stakes always show two decimals", () => {
    expect(formatMoney(500)).toBe("$5.00");
    expect(formatMoney(862)).toBe("$8.62");
  });
  it("balances drop the decimals only when whole", () => {
    expect(formatBalance(10000)).toBe("$100");
    expect(formatBalance(320)).toBe("$3.20");
    expect(formatBalance(0)).toBe("$0");
  });
  it("Return is signed, with a true minus, and unsigned at zero", () => {
    expect(formatSignedMoney(362)).toBe("+$3.62");
    expect(formatSignedMoney(-500)).toBe("\u2212$5.00");
    expect(formatSignedMoney(0)).toBe("$0.00");
    expect(formatSignedMoney(99_999)).toBe("+$999.99");
    expect(formatSignedMoney(-123_456)).toBe("\u2212$1.2K");
  });
  it("Volume goes compact from $1,000, rounding down so it never overstates", () => {
    expect(formatCompactMoney(99_900)).toBe("$999");
    expect(formatCompactMoney(100_000)).toBe("$1K");
    expect(formatCompactMoney(150_000)).toBe("$1.5K");
    expect(formatCompactMoney(230_000)).toBe("$2.3K");
    expect(formatCompactMoney(99_999_900)).toBe("$999.9K");
    expect(formatCompactMoney(120_000_000)).toBe("$1.2M");
  });
  it("prices are whole percentages", () => {
    expect(formatPct(58)).toBe("58%");
  });
});
