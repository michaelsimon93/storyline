"use client";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { NameResult } from "@/lib/profile";
import { NameField } from "./NameField";
import { SaveError } from "./SaveError";
import { useNameForm } from "./useNameForm";

// Why: first open shows this before any cards (design.md §6, STO-35). Copy is fixed in §5: sport-agnostic,
// no starting-balance pitch. The suggested name comes from the server render so it matches on hydration.
const STEPS = ["Read why it matters", "Pick YES or NO", "Picks lock when the game starts"];

export function WelcomeScreen({
  suggestion,
  onSubmit,
  className,
}: {
  suggestion: string;
  onSubmit: (name: string) => Promise<NameResult>;
  className?: string;
}) {
  const form = useNameForm(suggestion, onSubmit);
  return (
    <form
      className={cn("flex min-h-dvh flex-col justify-center gap-6 py-10", className)}
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit();
      }}
    >
      <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">The best stories in sports, one pick at a time</h1>
      <ol className="flex list-inside list-decimal flex-col gap-1 text-text-3">
        {STEPS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <NameField value={form.name} onChange={form.edit} status={form.status} onShuffle={form.shuffle} />
      <SaveError failure={form.failed} />
      <Button type="submit" disabled={form.pending || form.status !== "valid"}>
        Play now
      </Button>
    </form>
  );
}
