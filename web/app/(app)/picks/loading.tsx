import { Skeleton } from "@/components/ui/skeleton";

// Why (STO-216): the prefetched shell for the Picks tab, so a tap paints at once while the picks load. Blocks in the
// shape of the stats header and a few pick rows, in --surface/--surface-2 like the card skeleton (design.md §3). No spinner.
export default function PicksLoading() {
  return (
    <section aria-busy="true" aria-label="Loading your picks" className="flex flex-col gap-4 pt-4">
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-[72px] rounded-card-inner" />
        <Skeleton className="h-[72px] rounded-card-inner" />
        <Skeleton className="h-[72px] rounded-card-inner" />
      </div>
      <Skeleton className="mt-2 h-4 w-24" />
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-[76px] rounded-card-inner" />
      ))}
    </section>
  );
}
