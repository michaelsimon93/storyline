import { formatBalance } from "@/lib/money";
import { cn } from "@/lib/utils";

// Why: the header chip shows the name and balance and opens the edit-name sheet (design.md §6): name over balance on two lines. A real
// button, so it is keyboard reachable; the 44px touch target comes from min-h-11 (§7).
export function BalanceChip({
  name,
  balanceCents,
  onClick,
  className,
}: {
  name: string;
  balanceCents: number;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${name}, balance ${formatBalance(balanceCents)}. Edit name`}
      className={cn(
        "inline-flex min-h-12 min-w-24 flex-col items-start justify-center rounded-pill border border-border bg-surface-2 px-4 py-1 leading-tight text-text hover:bg-surface-raised",
        className,
      )}
    >
      <span className="max-w-full truncate text-[11px] font-semibold text-text-muted">{name}</span>
      <span className="self-end font-display text-[22px] leading-none font-extrabold">{formatBalance(balanceCents)}</span>
    </button>
  );
}
