"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useBalance } from "@/components/BalanceProvider";
import { ClaimModal } from "@/components/storyline/ClaimModal";
import { toast } from "@/components/ui/sonner";
import { collectClaim, logClaimModal, type ClaimStatus } from "@/lib/claim";
import { formatBalance } from "@/lib/money";

// Why: three places offer the daily claim (the once-a-day modal, the glowing balance pill, the Out of funds card), and
// they must agree the moment one of them collects, so they share one state here (STO-22). The server's claim_status()
// is the truth; a refresh that brings a new one replaces ours, as BalanceProvider does for the balance.
// The modal opens by itself once per storyline day, on Stories only, and only if no device has shown it today
// (modalShownToday comes from the events log, not browser storage). After that, the pill is the way back in.
export interface Claim {
  available: boolean;
  amountCents: number;
  busy: boolean;
  /** Opens the modal (the pill's tap). */
  open: () => void;
  /** Collects right away (the Out of funds card's button, and the modal's Collect). */
  collect: () => Promise<void>;
  /** Right after a collect, the balance before it: the header pill rolls up from here (STO-224). */
  rollFromCents?: number;
  /** The pill calls this when the roll has landed. */
  endRoll: () => void;
}
const Ctx = React.createContext<Claim | null>(null);

// Fixed copy for a failed collect, following the failed-pick pattern (design.md §5).
const FAILED = {
  network: (amount: string) => `Couldn't collect your ${amount}. Check your connection and try again.`,
  session: (amount: string) => `Couldn't collect your ${amount}. Reload the page and try again.`,
  other: (amount: string) => `Couldn't collect your ${amount}. Try again.`,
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

  const collect = React.useCallback(async () => {
    if (!status?.claimable || busy) return;
    setBusy(true);
    const r = await collectClaim();
    setBusy(false);
    const amount = formatBalance(status.amountCents);
    if (r.kind === "failed") {
      toast(FAILED[r.reason](amount));
      return;
    }
    setStatus({ ...status, claimable: false });
    setOpen(false);
    if (r.kind === "collected") {
      if (balance) {
        setRollFrom(balance.balanceCents);
        balance.adjust(r.amountCents);
      }
      setAnnounce(`${formatBalance(r.amountCents)} added`);
    }
    router.refresh(); // brings the ledger's balance and today's status; "gone" means another tab or device got there first
  }, [status, busy, balance, router]);

  const value = React.useMemo<Claim | null>(
    () =>
      status
        ? {
            available: status.claimable,
            amountCents: status.amountCents,
            busy,
            open: () => { autoShowing.current = false; setOpen(true); },
            collect,
            rollFromCents: rollFrom,
            endRoll: () => setRollFrom(undefined),
          }
        : null,
    [status, busy, collect, rollFrom],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <span role="status" className="sr-only">
        {announce}
      </span>
      {status && (
        <ClaimModal
          open={isOpen && status.claimable}
          onOpenChange={setOpen}
          amountCents={status.amountCents}
          onCollect={collect}
          collecting={busy}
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
