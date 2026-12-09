import { cn } from "@/lib/utils";

/** A static placeholder block in --surface-2 (design.md §3 Loading): no spinner, no shimmer, so reduced motion needs nothing. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("rounded-control bg-surface-2", className)} />;
}
