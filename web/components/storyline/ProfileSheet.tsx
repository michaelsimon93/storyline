"use client";

import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { formatSince } from "@/lib/day-format";
import { formatBalance } from "@/lib/money";
import type { PickRecord } from "@/lib/record";
import { StatTile } from "./StatTile";

// Why: opened from the header avatar (design.md §6). Names are permanent for now (STO-207), so the sheet is read-only:
// the name as plain text, Balance, Record and Playing since tiles, and the browser note. Record counts like My Picks'
// (won–lost, voids left out) so the two never disagree. No title bar, close button or form:
// the sheet hugs its content and closes by tapping the scrim, swiping down or Escape (vaul/Radix handle all three).
// The name doubles as the dialog's accessible title.
export function ProfileSheet({
  open,
  onOpenChange,
  name,
  balanceCents,
  since = null,
  record = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  balanceCents: number;
  /** When the profile was made (ISO timestamp); the tile is left out when unknown. */
  since?: string | null;
  /** Settled won–lost; the tile is left out when it couldn't be loaded. */
  record?: PickRecord | null;
}) {
  const sinceLabel = since ? formatSince(since) : "";
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="gap-4">
        <DrawerTitle className="truncate">{name}</DrawerTitle>
        <div className="flex gap-2">
          <StatTile label="Balance" value={formatBalance(balanceCents)} className="justify-between px-3.5" />
          {record && <StatTile label="Record" value={`${record.won}–${record.lost}`} className="justify-between px-3.5" />}
          {/* justify-between: "Playing since" wraps in a third of a phone-width sheet; this keeps the values on one baseline. */}
          {sinceLabel && <StatTile label="Playing since" value={sinceLabel} className="justify-between px-3.5" />}
        </div>
        <DrawerDescription className="flex items-start gap-2 text-xs leading-relaxed text-text-muted">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-px shrink-0">
            <rect x="5" y="2" width="14" height="20" rx="2" />
            <path d="M12 18h.01" />
          </svg>
          Your picks and balance live in this browser. Clearing it or switching phones starts you over.
        </DrawerDescription>
      </DrawerContent>
    </Drawer>
  );
}
