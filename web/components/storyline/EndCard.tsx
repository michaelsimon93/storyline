import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { StatTile } from "./StatTile";

// Why: the 11th slot in the loop (design.md §3, STO-16). "Seen" means the card was the active card on this
// device today, so "done" is seen all, not picked all. Gold is allowed here: the end card is one of the
// places `--reward` is reserved for (the foil, the glow and the icon), but Track my picks is a regular CTA,
// so it stays primary blue (design.md §2). Shortcuts show at most 3 unseen cards, then "+N more".
// Layout follows the canvas EndCard board: same 7px foil frame as a story card, content top-aligned and left-aligned.
export const MAX_SHORTCUTS = 3;

export type EndCardShortcut = { id: string; name: string; line: string; /** 1-based slot in today's set. */ position: number };

export type EndCardProps = { className?: string; /** Storylines in today's set. */ total: number } & (
  | {
      variant: "some-unseen";
      /** Cards not yet seen today. */
      unseenCount: number;
      shortcuts: EndCardShortcut[];
      onSelect?: (id: string) => void;
    }
  | { variant: "all-seen"; picksToday: number; ifAllHitCents: number; onTrack?: () => void }
);

function CheckIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

function StackIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="3" width="13" height="18" rx="2" />
      <path d="M20 6v13a2 2 0 0 1-2 2" />
    </svg>
  );
}

function Frame({ variant, className, icon, title, sub, children }: {
  variant: EndCardProps["variant"];
  className?: string;
  icon: ReactNode;
  title: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <section
      data-variant={variant}
      aria-label="End of today's storylines"
      className={cn(
        "relative h-[488px] w-[300px] shrink-0 overflow-hidden rounded-card p-[7px] shadow-card",
        "bg-[linear-gradient(135deg,var(--reward-deep)_0%,var(--reward)_50%,var(--reward-deep)_100%)]",
        className,
      )}
    >
      <div className="flex h-full flex-col gap-4 overflow-hidden rounded-card-inner bg-surface bg-[radial-gradient(circle_at_50%_0%,var(--reward-soft)_0%,var(--surface)_60%)] px-5 pt-7 pb-5">
        <div aria-hidden="true" data-icon={variant === "all-seen" ? "check" : "stack"} className="flex size-16 items-center justify-center rounded-[20px] border border-reward-deep bg-surface-2 text-reward">
          {icon}
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-[28px] leading-[1.05] font-extrabold tracking-[-0.02em] text-text">{title}</h2>
          <p className="text-[14px] leading-[1.45] text-text-3">{sub}</p>
        </div>
        {children}
        <p className="mt-auto text-center text-[12px] text-text-muted">Swipe to start over from #1</p>
      </div>
      <div aria-hidden="true" className="sheen pointer-events-none absolute inset-0" />
    </section>
  );
}

export function EndCard(props: EndCardProps) {
  if (props.variant === "all-seen") {
    return (
      <Frame
        variant="all-seen"
        className={props.className}
        icon={<CheckIcon />}
        title="All caught up"
        sub={`You've seen ${props.total === 1 ? "today's storyline" : `all ${props.total} storylines`}. New ones drop tomorrow morning.`}
      >
        <div className="grid grid-cols-2 gap-2">
          <StatTile label="Picks today" value={`${props.picksToday} of ${props.total}`} className="px-3" />
          <StatTile label="If all hit" value={formatMoney(props.ifAllHitCents)} className="px-3" />
        </div>
        <Button variant="primary" className="mt-auto w-full" onClick={props.onTrack}>
          Track my picks
        </Button>
      </Frame>
    );
  }

  const shown = props.shortcuts.slice(0, MAX_SHORTCUTS);
  const more = props.unseenCount - shown.length;
  return (
    <Frame
      variant="some-unseen"
      className={props.className}
      icon={<StackIcon />}
      title={`${props.unseenCount} ${props.unseenCount === 1 ? "storyline" : "storylines"} left`}
      sub="You swiped past these. Tap one to jump back."
    >
      <div className="flex flex-col gap-2">
        <ul className="flex flex-col gap-2">
          {shown.map((s) => (
            <li key={s.id}>
              <Button
                variant="secondary"
                shape="control"
                className="min-h-12 w-full min-w-0 justify-between px-3.5 py-0"
                onClick={() => props.onSelect?.(s.id)}
              >
                <span className="flex min-w-0 flex-col items-start gap-0.5">
                  <span className="max-w-full truncate font-display text-[17px] leading-none font-extrabold uppercase">{s.name}</span>
                  <span className="max-w-full truncate text-[12px] font-normal text-text-muted">
                    #{s.position} · {s.line}
                  </span>
                </span>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="text-text-muted">
                  <path d="M9 18l6-6-6-6" />
                </svg>
              </Button>
            </li>
          ))}
        </ul>
        {more > 0 && <p className="text-[12px] text-text-muted">+{more} more</p>}
      </div>
    </Frame>
  );
}
