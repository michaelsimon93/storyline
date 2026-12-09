import { Skeleton } from "@/components/ui/skeleton";

// Why (STO-216): the prefetched shell for the Picks tab, so a tap paints at once while the picks load. It keeps the
// shape of MyPicks (three stat tiles, then a section label over its pick rows, at the same sizes and gaps) so the swap
// doesn't jump. Static blocks like the card skeleton (design.md §3): no spinner. role="status" so a screen reader
// hears that it's loading, without adding a landmark.
export default function PicksLoading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading your picks" className="flex flex-col gap-6 pt-4">
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-18 rounded-tile" />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-20" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-19 rounded-tile border border-border-subtle bg-surface" />
        ))}
      </div>
    </div>
  );
}
