import { cn } from "@/lib/utils";

// Why: one badge for every card and row status (design.md §3). Each status has a word, never color alone
// (§7). The Live dot is static in v1: nothing loops except the Live dot, and that ships in v1.1 (STO-43).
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
// The word stays in the DOM as screen-reader text, so the badge still names its status (design.md §7).
function LockIcon() {
  return (
    <svg data-icon="lock" aria-hidden="true" width="12" height="14" viewBox="0 0 12 16" fill="currentColor" fillRule="evenodd">
      <path d="M3 7V4.5a3 3 0 0 1 6 0V7H7.4V4.5a1.4 1.4 0 0 0-2.8 0V7ZM2 7h8a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

export function StatusBadge({ kind, label, className }: StatusBadgeProps) {
  const muted = kind === "ruled-out" || kind === "void" || kind === "paused";
  const iconOnly = kind === "locked";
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
      {iconOnly && <LockIcon />}
      {kind === "live" ? (
        `Live${label ? ` · ${label}` : ""}`
      ) : (
        <span className={iconOnly ? "sr-only" : undefined}>{TEXT[kind]}</span>
      )}
    </span>
  );
}
