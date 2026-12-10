"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useBalance } from "@/components/BalanceProvider";
import { useClaim } from "@/components/ClaimProvider";
import { BalanceChip } from "@/components/storyline/BalanceChip";
import { AvatarButton } from "@/components/storyline/AvatarButton";
import { ProfileSheet } from "@/components/storyline/ProfileSheet";
import { formatDay } from "@/lib/day-format";
import { screenTitle } from "@/lib/tabs";
import type { PickRecord } from "@/lib/record";

// Why: one row with the screen title on the left and, on the right, a balance pill that hugs the amount and an avatar (design.md §6).
// Every tab's title lives here, derived from the route, so it shares the row with the balance and avatar on
// every screen (STO-172); pages don't render their own <h1>. The avatar opens the read-only profile sheet (STO-207).
export function AppHeader({
  name,
  balanceCents,
  since = null,
  record = null,
  day,
}: {
  name: string;
  balanceCents: number;
  /** When the profile was made (ISO timestamp), for the sheet's "Playing since" tile. */
  since?: string | null;
  /** Settled won–lost, for the sheet's Record tile; null hides the tile. */
  record?: PickRecord | null;
  /** The storyline day ("2026-12-07"), or null when it couldn't be loaded: the date line shows on Stories only. */
  day?: string | null;
}) {
  const [open, setOpen] = useState(false);
  // The live balance when a provider is above us (a pick lowers it before the refresh lands); else the server's.
  const live = useBalance()?.balanceCents ?? balanceCents;
  // While the daily claim is ready, the pill glows gold and opens the claim modal on every tab (STO-22).
  const claim = useClaim();
  const path = usePathname();
  const onStories = path === "/";
  const title = screenTitle(path);
  return (
    <header className="flex items-center justify-between gap-3 pt-3">
      {title && (
        // min-w-0 + truncate: on a 320px phone with a 6-digit balance, "Leaderboard" would push the avatar off screen.
        <div className="min-w-0">
          {onStories && day && <p className="text-xs font-semibold tracking-[0.12em] text-text-muted uppercase">{formatDay(day)}</p>}
          <h1 className="truncate text-[26px] leading-tight font-extrabold tracking-[-0.02em]">{title}</h1>
        </div>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <BalanceChip
          balanceCents={live}
          claimCents={claim?.amountCents}
          onClaim={claim?.available ? claim.open : undefined}
          rollFromCents={claim?.rollFromCents}
          onRollEnd={claim?.endRoll}
        />
        <AvatarButton name={name} onClick={() => setOpen(true)} />
      </div>
      <ProfileSheet open={open} onOpenChange={setOpen} name={name} balanceCents={live} since={since} record={record} />
    </header>
  );
}
