import Link from "next/link";
import { cn } from "@/lib/utils";

// Why: the "Cards | List" switch and the "N of 10 picked" count sit in one row under the header (design.md §6).
// In v1 List goes to the same "coming soon" screen as the old List tab did, so it is a real link, not a toggle.
// The total is the slate size, so it follows the number of cards the day has, not a hard-coded 10.
export function ViewSwitch({ picked, total }: { picked: number; total: number }) {
  const seg = "inline-flex min-h-11 items-center rounded-pill px-[18px] text-[13px] font-semibold";
  return (
    <div className="flex items-center justify-between pt-3">
      <nav aria-label="Stories view" className="inline-flex gap-1 rounded-pill border border-border bg-surface-2 p-1">
        <Link href="/" aria-current="page" className={cn(seg, "bg-surface-raised text-text")}>Cards</Link>
        <Link href="/list" className={cn(seg, "text-text-muted")}>List</Link>
      </nav>
      <p className="text-[13px] font-semibold text-text-muted">{picked} of {total} picked</p>
    </div>
  );
}
