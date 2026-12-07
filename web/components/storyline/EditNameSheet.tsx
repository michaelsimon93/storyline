"use client";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import type { NameResult } from "@/lib/profile";
import { NameField } from "./NameField";
import { useNameForm } from "./useNameForm";

// Why: opened from the header chip (design.md §6). Same rules as the welcome screen; a rename is a plain
// update of display_name, so the same database trigger checks it. The form remounts on each open so a
// half-typed or rejected name doesn't linger.
export function EditNameSheet({
  open,
  onOpenChange,
  currentName,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string;
  onSubmit: (name: string) => Promise<NameResult>;
}) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {open && <Form currentName={currentName} onSubmit={onSubmit} onDone={() => onOpenChange(false)} />}
      </DrawerContent>
    </Drawer>
  );
}

function Form({ currentName, onSubmit, onDone }: { currentName: string; onSubmit: (n: string) => Promise<NameResult>; onDone: () => void }) {
  const form = useNameForm(currentName, onSubmit, onDone);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit();
      }}
    >
      <DrawerTitle>Edit name</DrawerTitle>
      <NameField id="edit-name" value={form.name} onChange={form.edit} status={form.status} onShuffle={form.shuffle} />
      {form.failed && (
        <p role="alert" className="text-[13px] text-error">
          Couldn&apos;t save your name. Check your connection and try again.
        </p>
      )}
      <DrawerDescription className="text-[13px] text-text-muted">
        Your picks and balance live in this browser.
      </DrawerDescription>
      <Button type="submit" disabled={form.pending || form.status !== "valid"}>
        Save
      </Button>
    </form>
  );
}
