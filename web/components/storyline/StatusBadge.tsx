import { cn } from "@/lib/utils";

// Why: one badge for every card and row status (design.md §3). Each status has a word, never color alone
// (§7). The Live dot is static in v1: nothing loops except the Live dot, and that ships in v1.1 (STO-43).
// "Ruled out" and "Paused" are separate kinds: a ruled-out player is an ESPN Out and refunds when the market
// voids (STO-14, ADR-004); a paused market is a Kalshi pause and refunds nothing (design.md §8, still open).
export type StatusKind = "tipoff" | "live" | "final" | "locked" | "ruled-out" | "paused" | "void";

export interface StatusBadgeProps {
  kind: StatusKind;
  /** The tip-off time ("7:30 PM") for `tipoff`, or the period ("Q3") for `live`. */
  label?: string;
  className?: string;
}

const TEXT: Record<Exclude<StatusKind, "tipoff" | "live">, string> = {
  final: "Final",
  locked: "Locked",
  "ruled-out": "Ruled out",
  paused: "Paused",
  void: "Void",
};

export function StatusBadge({ kind, label, className }: StatusBadgeProps) {
  const muted = kind === "ruled-out" || kind === "void" || kind === "paused";
  return (
    <span
      data-kind={kind}
      className={cn(
        "inline-flex min-h-6 items-center gap-1 rounded-pill bg-scrim px-3 text-xs font-bold tracking-[0.08em] whitespace-nowrap uppercase",
        muted ? "text-void" : "text-text",
        className,
      )}
    >
      {kind === "live" && <span aria-hidden="true">●</span>}
      {kind === "tipoff" ? label : kind === "live" ? `Live${label ? ` · ${label}` : ""}` : TEXT[kind]}
    </span>
  );
}
