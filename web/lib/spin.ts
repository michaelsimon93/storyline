// Why: the daily spin's amount is picked by the server (claim_daily, ADR-028); the wheel only has to land on a slice
// that shows it. These are the two pure pieces: which amount sits on which slice, and how far to turn to land on one.
// Slices are equal size (Michael, Dec 15); the weighting is in the server's pick, not in slice widths.

/**
 * The designed order for six amounts (canvas row "Daily claim: spin to collect", variant B), clockwise from 12 o'clock,
 * as ranks into the amounts sorted smallest first: three of the smallest, three of the next, one each of the rest,
 * spread so no two equal amounts touch.
 */
const SIX_LAYOUT = [0, 1, 2, 0, 3, 1, 0, 5, 1, 4] as const;

/** The wheel's slices, clockwise from 12 o'clock. Amounts come from claim_status(), smallest first. */
export function wheelLayout(amountsCents: number[]): number[] {
  const sorted = [...amountsCents].sort((a, b) => a - b);
  // Retuned odds with a different number of amounts still get a working wheel: one slice each.
  if (sorted.length !== 6) return sorted;
  return SIX_LAYOUT.map((rank) => sorted[rank]);
}

/**
 * The wheel's next rotation (degrees, clockwise) so the pointer at 12 o'clock lands inside a slice showing amountCents:
 * a few full turns past the current rotation, then on a random matching slice, off its center by up to a third of a
 * slice so it doesn't look staged. Returns null when no slice shows the amount (the caller then skips the animation).
 * `random` is injectable for tests.
 */
export function landingRotation(
  layout: number[],
  amountCents: number,
  fromDeg: number,
  { turns = 5, random = Math.random }: { turns?: number; random?: () => number } = {},
): number | null {
  const matches = layout.flatMap((a, i) => (a === amountCents ? [i] : []));
  if (matches.length === 0) return null;
  const slice = 360 / layout.length;
  const index = matches[Math.min(matches.length - 1, Math.floor(random() * matches.length))];
  const jitter = (random() - 0.5) * (slice * 2) / 3;
  const center = (index + 0.5) * slice + jitter;
  // The slice's center sits at `center` degrees on the wheel; turning the wheel by R puts it at center + R.
  // We want center + R ≡ 0 (mod 360), reached by turning forward from fromDeg.
  const forward = (((-center - fromDeg) % 360) + 360) % 360;
  return fromDeg + turns * 360 + forward;
}

/** Which slice is under the pointer at a rotation (for tests and the landed highlight). */
export function sliceAt(layoutLength: number, rotationDeg: number): number {
  const slice = 360 / layoutLength;
  const atPointer = (((-rotationDeg) % 360) + 360) % 360;
  return Math.floor(atPointer / slice) % layoutLength;
}
