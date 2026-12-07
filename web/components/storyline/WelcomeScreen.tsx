"use client";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { NameResult } from "@/lib/profile";
import { NameField } from "./NameField";
import { SaveError } from "./SaveError";
import { useNameForm } from "./useNameForm";
import { Wordmark } from "./Wordmark";

// Why: first open shows this before any cards (design.md §6, STO-35). Copy is fixed in §5: sport-agnostic,
// no starting-balance pitch. The suggested name comes from the server render so it matches on hydration.
// Layout follows the canvas's first-open artboard (STO-183): top-aligned, Play now pinned to the bottom where
// a thumb reaches it. Step numerals stay neutral, not gold, because gold is reserved (design.md §2).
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
      className={cn("flex min-h-dvh flex-col gap-7 pt-7 pb-6", className)}
      onSubmit={(e) => {
        e.preventDefault();
        void form.submit();
      }}
    >
      <Wordmark />
      <h1 className="text-[34px] leading-[1.05] font-extrabold tracking-[-0.03em] text-text">The best stories in sports, one pick at a time</h1>
      {/* role="list": Safari drops list semantics from an unstyled <ol>, and the numerals are aria-hidden. */}
      <ol role="list" className="flex flex-col gap-2.5">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-3 text-sm text-text-2">
            <span
              aria-hidden="true"
              className="grid size-7 shrink-0 place-items-center rounded-pill border border-border bg-surface-2 font-display text-[15px] leading-none font-extrabold text-text"
            >
              {i + 1}
            </span>
            {s}
          </li>
        ))}
      </ol>
      <NameField value={form.name} onChange={form.edit} status={form.status} onShuffle={form.shuffle} />
      <div className="mt-auto flex flex-col gap-3">
        <SaveError failure={form.failed} />
        <Button type="submit" className="min-h-[54px] w-full" disabled={form.pending || form.status !== "valid"}>
          Play now
        </Button>
      </div>
    </form>
  );
}
