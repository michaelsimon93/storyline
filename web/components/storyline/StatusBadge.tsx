import { cn } from "@/lib/utils";

// Why: one badge for every card and row status (design.md §3). Each status has a word, never color alone
// (§7). The Live dot is static in v1: it loops from v1.1 (STO-43). The only other loop is the claim pill's glow (§2 Motion).
// "Ruled out" and "Paused" are separate kinds: a ruled-out player is an ESPN Out and refunds when the market
// voids (STO-14, ADR-004); a paused market is a Kalshi pause and refunds nothing (design.md §8, still open).
export type StatusKind = "live" | "final" | "locked" | "ruled-out" | "paused" | "void";

export interface StatusBadgeProps {
  kind: StatusKind;
  /** The period ("Q3") for `live`. */
  label?: string;
  className?: string;
}

const TEXT: Record<Exclude<StatusKind, "live">, string> = {
  final: "Final",
  locked: "Locked",
  "ruled-out": "Ruled out",
  paused: "Paused",
  void: "Void",
};

// Why: Locked is the badge people see most after tip-off, so it reads as an icon, not a word (Michael, STO-190).
// Ruled out went icon-only too (Michael, Dec 8, STO-204, over shortening it to "Out" or shrinking the disc):
// with the headshot centered in the art, the word was wide enough to cover the ring, and the footer already says
// "Ruled out". The word stays in the DOM as screen-reader text, so
// the badge still names its status (design.md §7).
// A circle with a slash through it, in the lock's 12×16 box so both icon badges are the same size.
function RuledOutIcon() {
  return (
    <svg data-icon="ruled-out" aria-hidden="true" width="12" height="14" viewBox="0 0 12 16" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="6" cy="8" r="5" />
      <path d="M2.5 4.5l7 7" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg data-icon="lock" aria-hidden="true" width="12" height="14" viewBox="0 0 12 16" fill="currentColor" fillRule="evenodd">
      <path d="M3 7V4.5a3 3 0 0 1 6 0V7H7.4V4.5a1.4 1.4 0 0 0-2.8 0V7ZM2 7h8a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

export function StatusBadge({ kind, label, className }: StatusBadgeProps) {
  const muted = kind === "ruled-out" || kind === "void" || kind === "paused";
  const iconOnly = kind === "locked" || kind === "ruled-out";
  return (
    <span
      data-kind={kind}
      data-testid="status-badge"
      className={cn(
        "inline-flex min-h-6 items-center gap-1 rounded-pill bg-scrim text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase",
        iconOnly ? "min-w-6 justify-center px-2" : "px-3",
        muted ? "text-void" : "text-text",
        className,
      )}
    >
      {kind === "live" && <span aria-hidden="true">●</span>}
      {kind === "locked" && <LockIcon />}
      {kind === "ruled-out" && <RuledOutIcon />}
      {kind === "live" ? (
        `Live${label ? ` · ${label}` : ""}`
      ) : (
        <span className={iconOnly ? "sr-only" : undefined}>{TEXT[kind]}</span>
      )}
    </span>
  );
}
