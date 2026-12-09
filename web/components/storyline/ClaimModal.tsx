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
      {/* The gold light from the top edge and the shaded, haloed coin follow the canvas's DailyClaim modal (STO-22). */}
      <DialogContent className="items-center gap-4 border-reward-border bg-[radial-gradient(circle_at_50%_0%,var(--reward-glow)_0%,var(--surface)_62%)] text-center">
        <span
          aria-hidden="true"
          className="grid size-24 place-items-center rounded-pill border-4 border-reward-light bg-[radial-gradient(circle_at_35%_30%,var(--reward-light)_0%,var(--reward)_55%,var(--reward-shade)_100%)] font-display text-[38px] leading-none font-extrabold text-reward-ink shadow-reward-coin"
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
