"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { useBalance } from "@/components/BalanceProvider";
import { BalanceChip } from "@/components/storyline/BalanceChip";
import { NameButton } from "@/components/storyline/NameButton";
import { EditNameSheet } from "@/components/storyline/EditNameSheet";
import { formatDay } from "@/lib/day-format";
import type { NameResult } from "@/lib/profile";

// Why: one row with the screen title on the left and, on the right, the name over a balance pill that hugs the amount (design.md §6).
// The Stories screen's title lives here so it shares the row; the other tabs still title themselves in their
// page until they are built. The name opens the edit-name sheet (STO-35).
export function AppHeader({
  name,
  balanceCents,
  day,
  onRename,
}: {
  name: string;
  balanceCents: number;
  /** The storyline day ("2026-12-07"), or null when it couldn't be loaded: the date line shows on Stories only. */
  day?: string | null;
  onRename: (name: string) => Promise<NameResult>;
}) {
  const [open, setOpen] = useState(false);
  // The live balance when a provider is above us (a pick lowers it before the refresh lands); else the server's.
  const live = useBalance()?.balanceCents ?? balanceCents;
  const path = usePathname();
  const onStories = path === "/" || path === "/list"; // List is the second view of Stories, so it keeps the title and date
  return (
    <header className="flex items-center justify-between gap-3 pt-3">
      {onStories && (
        <div>
          {day && <p className="text-xs font-semibold tracking-[0.12em] text-text-muted uppercase">{formatDay(day)}</p>}
          <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em]">Storylines</h1>
        </div>
      )}
      <div className="ml-auto flex min-w-0 flex-col items-end gap-1">
        <NameButton name={name} onClick={() => setOpen(true)} />
        <BalanceChip balanceCents={live} />
      </div>
      <EditNameSheet open={open} onOpenChange={setOpen} currentName={name} onSubmit={onRename} />
    </header>
  );
}
