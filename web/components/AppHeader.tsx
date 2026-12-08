"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useBalance } from "@/components/BalanceProvider";
import { BalanceChip } from "@/components/storyline/BalanceChip";
import { AvatarButton } from "@/components/storyline/AvatarButton";
import { EditNameSheet } from "@/components/storyline/EditNameSheet";
import { formatDay } from "@/lib/day-format";
import { screenTitle } from "@/lib/tabs";
import type { NameResult } from "@/lib/profile";

// Why: one row with the screen title on the left and, on the right, a balance pill that hugs the amount and an avatar (design.md §6).
// Every tab's title lives here, derived from the route, so it shares the row with the balance and avatar on
// every screen (STO-172); pages don't render their own <h1>. The avatar opens the edit-name sheet (STO-35).
export function AppHeader({
  name,
  balanceCents,
  since = null,
  day,
  onRename,
}: {
  name: string;
  balanceCents: number;
  /** When the profile was made (ISO timestamp), for the sheet's "Playing since" tile. */
  since?: string | null;
  /** The storyline day ("2026-12-07"), or null when it couldn't be loaded: the date line shows on Stories only. */
  day?: string | null;
  onRename: (name: string) => Promise<NameResult>;
}) {
  const [open, setOpen] = useState(false);
  // The live balance when a provider is above us (a pick lowers it before the refresh lands); else the server's.
  const live = useBalance()?.balanceCents ?? balanceCents;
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
        <BalanceChip balanceCents={live} />
        <AvatarButton name={name} onClick={() => setOpen(true)} />
      </div>
      <EditNameSheet open={open} onOpenChange={setOpen} currentName={name} balanceCents={live} since={since} onSubmit={onRename} />
    </header>
  );
}
