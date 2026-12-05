// Why: the one payout rule and the money formats from design.md §4, so no component recomputes them (STO-43).
// Payout = round(stake × 100 ÷ price_cents), the same rule the settlement SQL uses.

export function payoutCents(priceCents: number, stakeCents: number): number {
  return Math.round((stakeCents * 100) / priceCents);
}

/** Payouts, refunds and stakes: always two decimals ("$8.62", "$5.00"). No signs. */
export function formatMoney(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** Balances and round stakes in copy: no decimals when whole ("$100", "$5"), two decimals otherwise ("$3.20"). */
export function formatBalance(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : formatMoney(cents);
}

/** Prices are whole percentages ("58%"), never cents or odds. */
export function formatPct(priceCents: number): string {
  return `${priceCents}%`;
}
