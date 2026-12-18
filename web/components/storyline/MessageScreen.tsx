import { cn } from "@/lib/utils";

// Why: one frame for every full-screen message (the Stories empty states, My Picks empty, Leaders coming soon), so the
// icon tile lands at the same height on every tab (Michael, Dec 10). Centering each screen's own content made the tile
// jump: a shorter headline or line sat lower. Instead the frame centers a fixed 21rem block (the tallest content today:
// a two-line headline, a three-line line and a button) between the header and the tab bar, and anchors content to that
// block's top; shorter content just leaves more room underneath. 12rem is the header row (pt-3 + 48px) plus main's
// pb-28 (112px) with ~20px to spare; on a short phone the top padding falls to 0 and nothing scrolls.
export function MessageScreen({
  icon,
  tone = "neutral",
  headline,
  line,
  action,
  backdrop,
  className,
  ...rest
}: {
  /** A 40px stroke icon (24 viewBox). */
  icon: React.ReactNode;
  /** "reward" only where design.md §2 lists gold (the Leaders trophy); "holiday" only on Christmas Eve (STO-246). */
  tone?: "neutral" | "reward" | "holiday";
  headline: React.ReactNode;
  line: React.ReactNode;
  action?: React.ReactNode;
  /** Still decoration drawn behind the content (Christmas Eve's snow). Hidden from screen readers by the caller. */
  backdrop?: React.ReactNode;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLElement>, "children">) {
  return (
    <section
      {...rest}
      className={cn(
        "relative isolate flex min-h-[calc(100dvh-12rem)] flex-col items-center gap-5 px-4 pt-[max(0px,calc((100dvh-12rem-21rem)/2))] text-center",
        className,
      )}
    >
      {backdrop}
      <div
        aria-hidden="true"
        className={cn(
          "flex size-[88px] shrink-0 items-center justify-center rounded-card border",
          tone === "reward" && "border-reward-border bg-reward-soft text-reward",
          tone === "holiday" && "border-holiday-border bg-(image:--holiday-tile) text-holiday",
          tone === "neutral" && "border-border bg-surface-2 text-text-2",
        )}
      >
        {icon}
      </div>
      <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-balance text-text">{headline}</h2>
      <p className="max-w-[290px] text-sm leading-normal text-balance text-text-3">{line}</p>
      {action}
    </section>
  );
}

/** The shared 40px stroke icon frame (24 viewBox), so every tile's icon has the same weight. */
export function MessageIcon({ children }: { children: React.ReactNode }) {
  return (
    <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
