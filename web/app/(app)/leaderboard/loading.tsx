import { Skeleton } from "@/components/ui/skeleton";

// Why (STO-216, STO-236): the prefetched shell for the Leaders tab, so a tap paints at once while the board loads. It
// keeps the board's shape (tabs row, three podium steps with #1 raised, then rows) so the swap doesn't jump. Static
// blocks, no spinner; role="status" so a screen reader hears that it's loading.
export default function LeaderboardLoading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading the leaderboard" className="flex flex-col gap-4 pt-3">
      <div className="-mx-6 flex gap-6 border-b border-border-subtle px-6 pb-3 pt-3">
        <Skeleton className="h-5 w-14" />
        <Skeleton className="h-5 w-10" />
        <Skeleton className="h-5 w-14" />
      </div>
      <div className="grid grid-cols-3 items-end gap-2 pt-5">
        <Skeleton className="h-32 rounded-t-tile rounded-b-none min-[360px]:h-44" />
        <Skeleton className="h-40 rounded-t-tile rounded-b-none min-[360px]:h-56" />
        <Skeleton className="h-28 rounded-t-tile rounded-b-none min-[360px]:h-40" />
      </div>
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 min-[360px]:h-14" />
        ))}
      </div>
    </div>
  );
}
