"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useBalance } from "@/components/BalanceProvider";
import { ClaimModal } from "@/components/storyline/ClaimModal";
import { toast } from "@/components/ui/sonner";
import { collectClaim, logClaimModal, type ClaimStatus } from "@/lib/claim";
import { formatBalance } from "@/lib/money";

// Why: three places offer the daily claim (the once-a-day modal, the glowing balance pill, the Out of funds card), and
// they must agree the moment one of them collects, so they share one state here (STO-22). Since the spin (STO-248)
// all three lead to the modal: the amount is only known once the wheel is spun, so there's no "collect $X" shortcut. The server's claim_status()
// is the truth; a refresh that brings a new one replaces ours, as BalanceProvider does for the balance.
// The modal opens by itself once per storyline day, on Stories only, and only if no device has shown it today
// (modalShownToday comes from the events log, not browser storage). After that, the pill is the way back in.
export interface Claim {
  available: boolean;
  busy: boolean;
  /** Opens the spin modal (the pill's tap and the Out of funds card's button). */
  open: () => void;
  /** Right after a collect, the balance before it: the header pill rolls up from here (STO-224). */
  rollFromCents?: number;
  /** The pill calls this when the roll has landed. */
  endRoll: () => void;
}
const Ctx = React.createContext<Claim | null>(null);

// Fixed copy for a failed spin, following the failed-pick pattern (design.md §5).
const FAILED = {
  network: "Couldn't spin. Check your connection and try again.",
  session: "Couldn't spin. Reload the page and try again.",
  other: "Couldn't spin. Try again.",
} as const;

export function ClaimProvider({ status: serverStatus, children }: { status: ClaimStatus | null; children: React.ReactNode }) {
  const [status, setStatus] = React.useState(serverStatus);
  const [seen, setSeen] = React.useState(serverStatus);
  if (seen !== serverStatus) {
    setSeen(serverStatus);
    setStatus(serverStatus);
  }
  const [isOpen, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [rollFrom, setRollFrom] = React.useState<number>();
  // A collect used to say "$10 added" in a toast, which sat over the ticker and tab bar on iPhone. The pill's roll
  // shows it now (STO-224); this hidden status still says it to screen readers, once.
  const [announce, setAnnounce] = React.useState("");
  const autoOpened = React.useRef(false);
  // Shown and dismissed events pair up: only the automatic showing is logged, so only its dismissal is too.
  const autoShowing = React.useRef(false);
  const balance = useBalance();
  const router = useRouter();
  const onStories = usePathname() === "/";

  React.useEffect(() => {
    if (autoOpened.current || !onStories || !status?.claimable || status.modalShownToday) return;
    autoOpened.current = true; // once per page life, even if the shown event hasn't reached the next refresh yet
    autoShowing.current = true;
    setOpen(true);
    logClaimModal("claim_modal_shown");
  }, [onStories, status]);

  // Paid but not yet shown: the wheel is turning or the result is up. The modal stays open through a refresh that
  // already says "claimed", and the balance only rolls once the user closes the result, so the roll isn't hidden
  // behind the modal.
  // A refresh between the win and Done may already include the win in the server balance, so the roll runs from the
  // balance before the spin to the one claim_daily returned, rather than adding the amount again (reviewer, PR 148).
  const [won, setWon] = React.useState<{ fromCents: number; toCents: number } | null>(null);

  const spin = React.useCallback(async (): Promise<number | null> => {
    if (!status?.claimable || busy) return null;
    setBusy(true);
    const r = await collectClaim();
    setBusy(false);
    if (r.kind === "failed") {
      toast(FAILED[r.reason]);
      return null;
    }
    if (r.kind === "gone") {
      // Another tab or device got there first: nothing to show, the claim just goes away.
      setStatus({ ...status, claimable: false });
      setOpen(false);
      router.refresh();
      return null;
    }
    setWon({ fromCents: balance?.balanceCents ?? r.balanceCents - r.amountCents, toCents: r.balanceCents });
    return r.amountCents;
  }, [status, busy, router, balance]);

  const finish = React.useCallback((amountCents: number) => {
    setWon(null);
    setOpen(false);
    setStatus((s) => (s ? { ...s, claimable: false } : s));
    if (balance && won) {
      setRollFrom(won.fromCents);
      balance.adjust(won.toCents - balance.balanceCents);
    }
    setAnnounce(`${formatBalance(amountCents)} added`);
    router.refresh(); // brings the ledger's balance and today's status
  }, [balance, router, won]);

  const value = React.useMemo<Claim | null>(
    () =>
      status
        ? {
            available: status.claimable,
            busy,
            open: () => { autoShowing.current = false; setOpen(true); },
            rollFromCents: rollFrom,
            endRoll: () => setRollFrom(undefined),
          }
        : null,
    [status, busy, rollFrom],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <span role="status" className="sr-only">
        {announce}
      </span>
      {status && (
        <ClaimModal
          open={isOpen && (status.claimable || won !== null)}
          onOpenChange={setOpen}
          wheelCents={status.wheelCents}
          onSpin={spin}
          onDone={finish}
          onDismiss={() => {
            setOpen(false);
            if (autoShowing.current) logClaimModal("claim_modal_dismissed");
            autoShowing.current = false;
          }}
        />
      )}
    </Ctx.Provider>
  );
}

/** Today's claim, or null outside a provider or when it couldn't be loaded (then nothing offers a claim). */
export function useClaim(): Claim | null {
  return React.useContext(Ctx);
}
