"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatBalance } from "@/lib/money";

// Why: the daily claim opens once per storyline day over the Stories screen, with "Not now" as the way out
// (design.md §6, STO-22). Copy never names a clock time: the rollover hour is configurable (STO-48), so it
// says "today" and "tomorrow". The amount is a prop because it is an app_config value, not a constant.
// Focus trap, Escape and focus return come from the Dialog building block. Escape, the X and the overlay count as
// "Not now" (they call onDismiss), so the Collect pill fallback shows however the modal was closed.
export function ClaimModal({
  open,
  onOpenChange,
  amountCents,
  onCollect,
  onDismiss,
  collecting = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  amountCents: number;
  onCollect?: () => void;
  onDismiss?: () => void;
  /** A collect is in flight: Collect is disabled so it can't look tappable twice. */
  collecting?: boolean;
}) {
  const amount = formatBalance(amountCents);
  return (
    <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) onDismiss?.(); }}>
      <DialogContent className="items-center border-reward-border text-center">
        <span
          aria-hidden="true"
          className="grid size-20 place-items-center rounded-pill bg-reward font-display text-[32px] font-extrabold text-reward-ink"
        >
          {amount}
        </span>
        <DialogTitle>Your daily {amount}</DialogTitle>
        <DialogDescription>Your {amount} for today. It's gone tomorrow.</DialogDescription>
        <Button variant="reward" className="w-full" onClick={onCollect} disabled={collecting}>
          Collect {amount}
        </Button>
        <Button variant="ghost" className="w-full" onClick={onDismiss}>
          Not now
        </Button>
      </DialogContent>
    </Dialog>
  );
}
