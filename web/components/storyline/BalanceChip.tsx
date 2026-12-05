import { formatBalance } from "@/lib/money";
import { cn } from "@/lib/utils";

// Why: the header chip shows the name and balance and opens the edit-name sheet (design.md §6). A real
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
        "inline-flex min-h-11 items-center gap-2 rounded-pill border border-border bg-surface-2 px-4 text-[13px] font-semibold text-text hover:bg-surface-raised",
        className,
      )}
    >
      <span className="max-w-[10ch] truncate text-text-3">{name}</span>
      <span className="font-display text-[17px] font-extrabold">{formatBalance(balanceCents)}</span>
    </button>
  );
}
