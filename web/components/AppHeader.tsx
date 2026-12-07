"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { BalanceChip } from "@/components/storyline/BalanceChip";
import { EditNameSheet } from "@/components/storyline/EditNameSheet";
import type { NameResult } from "@/lib/profile";

// Why: one row with the screen title on the left and the name and balance chip on the right (design.md §6).
// The Stories screen's title lives here so it shares the row; the other tabs still title themselves in their
// page until they are built. The chip opens the edit-name sheet (STO-35).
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
  const onStories = usePathname() === "/";
  return (
    <header className="flex items-center justify-between gap-3 pt-3">
      {onStories && <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em]">Storylines</h1>}
      <BalanceChip name={name} balanceCents={balanceCents} onClick={() => setOpen(true)} className="ml-auto" />
      <EditNameSheet open={open} onOpenChange={setOpen} currentName={name} onSubmit={onRename} />
    </header>
  );
}
