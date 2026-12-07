"use client";

import { useState } from "react";
import { BalanceChip } from "@/components/storyline/BalanceChip";
import { EditNameSheet } from "@/components/storyline/EditNameSheet";
import type { NameResult } from "@/lib/profile";

// Why: the name and balance chip opens the edit-name sheet (design.md §6, STO-35). Screen titles stay in
// each page for now; the card deck (STO-16) decides the final header layout.
export function AppHeader({
  name,
  balanceCents,
  onRename,
}: {
  name: string;
  balanceCents: number;
  onRename: (name: string) => Promise<NameResult>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <header className="flex justify-end pt-3">
      <BalanceChip name={name} balanceCents={balanceCents} onClick={() => setOpen(true)} />
      <EditNameSheet open={open} onOpenChange={setOpen} currentName={name} onSubmit={onRename} />
    </header>
  );
}
