import * as React from "react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Why: empty states replace the carousel and never show an error or a blank screen (design.md §3). Three
// situations, each with its own words. Layout follows the canvas board "Storylines running late" (STO-196): an icon
// tile, headline and line centered between the header and the tab bar, like the Leaders coming-soon screen.
// The canvas draws a gold clock; gold is reserved (§2), so the icon is neutral. No copy names a publish time: the
// schedule moves (STO-194), and the waiting state shows until STO-18 picks a state by time. `children` holds the
// claim box when the claim is available.
export type EmptyStateVariant = "waiting" | "running-late" | "no-games";

const COPY: Record<EmptyStateVariant, { headline: string; line: string; openPicks?: boolean }> = {
  waiting: { headline: "Today's storylines are on the way", line: "Fresh stories drop every morning. Check back soon." },
  "running-late": {
    headline: "Today's storylines are running late",
    line: "We're still picking tonight's best stories. Check back soon. It'll show up here on its own.",
    openPicks: true,
  },
  "no-games": { headline: "No games today", line: "Back tomorrow." },
};

function Icon({ variant }: { variant: EmptyStateVariant }) {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {variant === "no-games" ? (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4" />
          <path d="M8 3v4" />
          <path d="M3 11h18" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      )}
    </svg>
  );
}

export function EmptyState({
  variant,
  slateLine,
  children,
  className,
}: {
  variant: EmptyStateVariant;
  /** Waiting only: today's slate, e.g. "9 games tonight · first game 7:00 PM". Replaces the line when given. */
  slateLine?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const { headline, line, openPicks } = COPY[variant];
  return (
    <section
      data-variant={variant}
      className={cn("flex min-h-[calc(100dvh-12rem)] flex-col items-center justify-center gap-5 px-4 text-center", className)}
    >
      <div aria-hidden="true" className="flex size-[88px] items-center justify-center rounded-card border border-border bg-surface-2 text-text-2">
        <Icon variant={variant} />
      </div>
      <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">{headline}</h2>
      <p className="max-w-[290px] text-sm leading-normal text-text-3">{(variant === "waiting" && slateLine) || line}</p>
      {openPicks && (
        <Link href="/picks" className={buttonVariants({ variant: "secondary" })}>
          See my open picks
        </Link>
      )}
      {children}
    </section>
  );
}
