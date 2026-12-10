import { RollingAmount } from "@/components/storyline/RollingAmount";
import { formatBalance } from "@/lib/money";
import { cn } from "@/lib/utils";

// Why: the balance is its own pill, sized to the amount (design.md §6). The name used to live inside it, so a long name
// stretched the pill and left empty space beside the number. The pill is 48px tall, like the avatar beside it.
// Not a live region (§7): the sr-only word makes it read "Balance $12.50" when a user reaches it, and a change after a
// pick isn't announced on top of the pick confirmation.
// While the daily claim is ready (STO-22), the same pill turns gold with a pulsing glow and becomes a button that opens
// the claim modal. It replaces the gold "Collect" chip, so the header row keeps its width at 320px. The glow breathes
// (Michael, Dec 9), one of the two things allowed to loop (§2 Motion); only the shadow changes, so nothing shifts, and
// under reduced motion it holds still. Otherwise it stays a plain div: the only thing to do with it is read it.
// Right after a collect (STO-224), the pill stays gold and the amount rolls up from rollFromCents, then settles to
// plain; the colors ease back over --motion-sheet. The roll is hidden from screen readers, which read the new amount.
export function BalanceChip({
  balanceCents,
  claimCents,
  onClaim,
  rollFromCents,
  onRollEnd,
  className,
}: {
  balanceCents: number;
  /** Set right after the daily claim is collected: the amount rolls up from this balance, then onRollEnd fires. */
  rollFromCents?: number;
  onRollEnd?: () => void;
  /** The claim's size, shown in the button's name. */
  claimCents?: number;
  /** Set while the daily claim is ready: the pill glows and opens the claim modal. */
  onClaim?: () => void;
  className?: string;
}) {
  const base =
    "inline-flex min-h-12 items-center rounded-pill border px-4 font-display text-[22px] leading-none font-extrabold transition-[background-color,border-color,color,box-shadow] duration-(--motion-sheet) ease-standard";
  const gold = "border-reward bg-reward-soft text-reward-light shadow-reward-glow";
  if (onClaim) {
    return (
      <button
        type="button"
        data-slot="balance"
        onClick={onClaim}
        aria-label={`Balance ${formatBalance(balanceCents)}. Your daily ${formatBalance(claimCents ?? 0)} is ready`}
        className={cn(
          base,
          gold,
          "cursor-pointer animate-reward-pulse motion-reduce:animate-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-reward",
          className,
        )}
      >
        {formatBalance(balanceCents)}
      </button>
    );
  }
  if (rollFromCents !== undefined && onRollEnd) {
    return (
      <div data-slot="balance" className={cn(base, gold, className)}>
        <span className="sr-only">Balance {formatBalance(balanceCents)}</span>
        <span aria-hidden="true">
          <RollingAmount fromCents={rollFromCents} toCents={balanceCents} onDone={onRollEnd} />
        </span>
      </div>
    );
  }
  return (
    <div data-slot="balance" className={cn(base, "border-border bg-surface-2 text-text", className)}>
      <span className="sr-only">Balance </span>
      {formatBalance(balanceCents)}
    </div>
  );
}
