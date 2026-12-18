"use client";

import * as React from "react";
import { SpinWheel } from "@/components/storyline/SpinWheel";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatBalance } from "@/lib/money";
import { prefersReducedMotion, tokenMs } from "@/lib/motion";
import { landingRotation, wheelLayout } from "@/lib/spin";

// Why: the daily claim is a spin (Michael, Dec 15–16; canvas variant B; STO-248). The server picks the amount
// (claim_daily, ADR-028); this modal asks for it, then turns the wheel to a slice that shows it. Nothing on the screen
// decides money, so a flick, a fast tap or a reload can't change what's paid.
// Ready: wheel, "Spin for daily reward", gold Spin, Not now (no hint text, Michael). Spacing wheel→title 20,
// title→Spin 24, Spin→Not now 4. After: "You won $X!", "Come back tomorrow for another.", Done.
// Copy never names a clock time: the rollover hour is configurable (STO-48). Under reduced motion the wheel jumps
// straight to the result. Closing the modal any way before spinning counts as Not now; closing after a win counts as
// Done, since the money is already paid.
type Phase = "ready" | "spinning" | "won";

export function ClaimModal({
  open,
  onOpenChange,
  wheelCents,
  onSpin,
  onDone,
  onDismiss,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The wheel's amounts from claim_status(), any order. */
  wheelCents: number[];
  /** Collects today's claim; resolves to the amount paid, or null when nothing was paid (failed or already taken). */
  onSpin?: () => Promise<number | null>;
  /** The won screen was closed (Done, X, Escape or the scrim). */
  onDone?: (amountCents: number) => void;
  /** Closed before spinning. */
  onDismiss?: () => void;
}) {
  const layout = React.useMemo(() => wheelLayout(wheelCents), [wheelCents]);
  const [phase, setPhase] = React.useState<Phase>("ready");
  const [won, setWon] = React.useState<number | null>(null);
  const [rotation, setRotation] = React.useState(0);
  const [duration, setDuration] = React.useState(0);
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const doneRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  const spin = React.useCallback(async () => {
    if (phase !== "ready" || !onSpin) return;
    setPhase("spinning");
    const amount = await onSpin();
    if (amount === null) {
      setPhase("ready");
      return;
    }
    setWon(amount);
    const still = prefersReducedMotion();
    const ms = still ? 0 : tokenMs("--motion-spin");
    const target = landingRotation(layout, amount, rotation);
    if (target === null || ms === 0) {
      // Reduced motion, tests (no tokens), or an amount the wheel doesn't show: no turn, the result just appears.
      if (target !== null) setRotation(target);
      setDuration(0);
      setPhase("won");
      return;
    }
    setDuration(ms);
    setRotation(target);
    timer.current = setTimeout(() => setPhase("won"), ms + tokenMs("--motion-spin-hold"));
  }, [phase, onSpin, layout, rotation]);

  const close = () => {
    if (won !== null) {
      // Paid already: closing mid-spin or on the result both finish the claim.
      clearTimeout(timer.current);
      onDone?.(won);
    } else if (phase === "ready") {
      onDismiss?.();
    }
  };

  // A fresh day (or a reopen after a failure) starts from the ready screen.
  React.useEffect(() => {
    if (!open) {
      setPhase("ready");
      setWon(null);
    }
  }, [open]);

  const done = phase === "won" && won !== null;
  // The Spin button the focus was on is gone once the result is up, so focus moves to Done (keyboard users keep their
  // place, and screen readers land on the result's screen). The title is a polite live region, so the win is said.
  React.useEffect(() => { if (done) doneRef.current?.focus(); }, [done]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) return onOpenChange(true);
        if (phase === "spinning" && won === null) return; // the request is in flight: wait for its answer
        onOpenChange(false);
        close();
      }}
    >
      <DialogContent
        // The ready screen has no line of copy under the title (Michael, Dec 15), so it has no description to link.
        {...(done ? {} : { "aria-describedby": undefined })}
        className="items-center gap-0 border-reward-border bg-[radial-gradient(circle_at_50%_0%,var(--reward-glow)_0%,var(--surface)_62%)] pt-8 text-center">
        <SpinWheel
          layout={layout}
          rotationDeg={rotation}
          durationMs={duration}
          landed={done}
          disabled={phase !== "ready"}
          onFlick={() => void spin()}
        />
        <DialogTitle className="mt-5" aria-live="polite">{done ? `You won ${formatBalance(won)}!` : "Spin for daily reward"}</DialogTitle>
        {done ? (
          <>
            <DialogDescription className="mt-2">Come back tomorrow for another.</DialogDescription>
            <Button ref={doneRef} variant="reward" className="mt-6 w-full" onClick={() => { onOpenChange(false); close(); }}>
              Done
            </Button>
          </>
        ) : (
          <>
            <Button variant="reward" className="mt-6 w-full" onClick={() => void spin()} disabled={phase !== "ready" || !onSpin}>
              Spin
            </Button>
            <Button
              variant="ghost"
              className="mt-1 w-full"
              disabled={phase !== "ready"}
              onClick={() => { onOpenChange(false); close(); }}
            >
              Not now
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
