import { describe, expect, it } from "vitest";
import { formatBalance, formatMoney, formatPct, payoutCents } from "@/lib/money";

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
  it("prices are whole percentages", () => {
    expect(formatPct(58)).toBe("58%");
  });
});
