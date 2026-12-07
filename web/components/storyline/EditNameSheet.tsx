"use client";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { formatSince } from "@/lib/day-format";
import { formatBalance } from "@/lib/money";
import type { NameResult } from "@/lib/profile";
import { NameField } from "./NameField";
import { SaveError } from "./SaveError";
import { StatTile } from "./StatTile";
import { useNameForm } from "./useNameForm";

// Why: opened from the header avatar (design.md §6). Same rules as the welcome screen; a rename is a plain
// update of display_name, so the same database trigger checks it. The form remounts on each open so a
// half-typed or rejected name doesn't linger. Layout follows the canvas's "Edit name" artboard (STO-184):
// no shuffle (someone renaming already has a name in mind), a close button beside the title, Balance and Playing since tiles, and Save name only once the name changed,
// so tapping it can't send a no-op rename.
export function EditNameSheet({
  open,
  onOpenChange,
  currentName,
  balanceCents,
  since = null,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string;
  balanceCents: number;
  /** When the profile was made (ISO timestamp); the tile is left out when unknown. */
  since?: string | null;
  onSubmit: (name: string) => Promise<NameResult>;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {open && (
          <Form currentName={currentName} balanceCents={balanceCents} since={since} onSubmit={onSubmit} onDone={() => onOpenChange(false)} />
        )}
      </DrawerContent>
    </Drawer>
  );
}

function Form({
  currentName,
  balanceCents,
  since,
  onSubmit,
  onDone,
}: {
  currentName: string;
  balanceCents: number;
  since: string | null;
  onSubmit: (n: string) => Promise<NameResult>;
  onDone: () => void;
}) {
  const form = useNameForm(currentName, onSubmit, onDone);
  const changed = form.name.trim() !== currentName;
  const sinceLabel = since ? formatSince(since) : "";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit();
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <DrawerTitle>Your name</DrawerTitle>
        <DrawerClose asChild>
          <Button type="button" variant="secondary" size="icon" aria-label="Close">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </Button>
        </DrawerClose>
      </div>
      <NameField id="edit-name" value={form.name} onChange={form.edit} status={form.status} />
      <div className="grid grid-cols-2 gap-2">
        <StatTile label="Balance" value={formatBalance(balanceCents)} />
        {sinceLabel && <StatTile label="Playing since" value={sinceLabel} />}
      </div>
      <DrawerDescription className="flex items-start gap-2 text-xs leading-relaxed text-text-muted">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-px shrink-0">
          <rect x="5" y="2" width="14" height="20" rx="2" />
          <path d="M12 18h.01" />
        </svg>
        Your picks and balance live in this browser. Clearing it or switching phones starts you over.
      </DrawerDescription>
      <SaveError failure={form.failed} />
      <Button type="submit" className="min-h-[54px] w-full" disabled={form.pending || !changed || form.status !== "valid"}>
        Save name
      </Button>
    </form>
  );
}
