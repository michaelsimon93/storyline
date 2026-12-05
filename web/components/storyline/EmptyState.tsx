import * as React from "react";
import { cn } from "@/lib/utils";

// Why: empty states replace the carousel and never show an error or a blank screen (design.md §3). Three
// situations, each with its own words. `children` holds the claim box when the claim is available.
export type EmptyStateVariant = "waiting" | "running-late" | "no-games";

const COPY: Record<EmptyStateVariant, { headline: string; line?: string }> = {
  waiting: { headline: "Today's storylines drop around 11 AM ET" },
  "running-late": { headline: "Today's storylines are running late", line: "Check back soon. They'll show up here on their own." },
  "no-games": { headline: "No games today", line: "Back tomorrow." },
};

export function EmptyState({
  variant,
  slateLine,
  children,
  className,
}: {
  variant: EmptyStateVariant;
  /** Waiting only: today's slate, e.g. "9 games tonight · first game 7:00 PM". */
  slateLine?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const { headline, line } = COPY[variant];
  return (
    <section data-variant={variant} className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">{headline}</h2>
      {(variant === "waiting" ? slateLine : line) && <p className="text-[15px] text-text-3">{variant === "waiting" ? slateLine : line}</p>}
      {children}
    </section>
  );
}
