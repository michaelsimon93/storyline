import { formatBalance } from "@/lib/money";
import { cn } from "@/lib/utils";

// Why: the balance is its own pill, sized to the amount (design.md §6). The name used to live inside it, so a long name
// stretched the pill and left empty space beside the number. The pill is 48px tall, like the avatar beside it.
// Not a button: the only thing to do with a balance is read it. Not a live region either (§7): the sr-only word makes it
// read "Balance $12.50" when a user reaches it, and a change after a pick isn't announced on top of the pick confirmation.
export function BalanceChip({ balanceCents, className }: { balanceCents: number; className?: string }) {
  return (
    <div
      className={cn(
        "inline-flex min-h-12 items-center rounded-pill border border-border bg-surface-2 px-4 font-display text-[22px] leading-none font-extrabold text-text",
        className,
      )}
    >
      <span className="sr-only">Balance </span>
      {formatBalance(balanceCents)}
    </div>
  );
}
