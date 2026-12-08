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

/**
 * The My Picks Return stat: signed, two decimals ("+$3.62", "−$5.00", "$0.00"). The one place a sign is allowed
 * (design.md §4, Michael STO-213): a running total has no word like Won or Lost to carry its direction. The minus is
 * U+2212, which screen readers say as "minus".
 */
export function formatSignedMoney(cents: number): string {
  if (cents === 0) return formatMoney(0);
  // Past $1,000 it goes compact like Volume ("+$1.2K"), so it fits a third of the column at 28px (STO-213 reviewer).
  const abs = Math.abs(cents);
  return `${cents > 0 ? "+" : "\u2212"}${abs < 100_000 ? formatMoney(abs) : formatCompactMoney(abs)}`;
}

/** Totals that can grow large (My Picks Volume): a balance under $1,000, then "$1.5K" and "$2.3M", one decimal, ".0" dropped. */
export function formatCompactMoney(cents: number): string {
  if (cents < 100_000) return formatBalance(cents);
  const [unitCents, unit] = cents < 100_000_000 ? [100_000, "K"] : [100_000_000, "M"];
  // Tenths of the unit in whole numbers (no float drift), rounded down so $999,999 reads "$999.9K", never "$1000K".
  const tenths = Math.floor((cents * 10) / unitCents);
  return `$${tenths % 10 === 0 ? tenths / 10 : (tenths / 10).toFixed(1)}${unit}`;
}
