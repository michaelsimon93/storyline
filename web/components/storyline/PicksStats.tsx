import { formatCompactMoney, formatSignedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { StatTile } from "./StatTile";

// Why (STO-213, Michael Dec 8): My Picks opens with the user's three numbers in StatTiles (Michael kept the tiles), the
// same tile as the profile sheet and end card. The avatar + name that sat above them was dropped (Michael Dec 9): the
// header avatar already opens the profile, so it said the same thing twice.
// - Record: settled won–lost, voids left out (the same count as the profile sheet).
// - Return: the settled net, signed and colored (+ in --win, − in --loss). The only signed amount in the app (design.md §4):
//   a running total has no word like Won or Lost to carry its direction, and the sign is the cue that isn't color (§7).
// - Volume: every stake, open and settled. Compact past $1,000 ("$1.5K") so three columns never wrap.
export function PicksStats({
  won,
  lost,
  returnCents,
  volumeCents,
  className,
}: {
  won: number;
  lost: number;
  returnCents: number;
  volumeCents: number;
  className?: string;
}) {
  const tone = returnCents > 0 ? "win" : returnCents < 0 ? "loss" : "default";
  const stats: { label: string; value: string; tone?: "default" | "win" | "loss" }[] = [
    { label: "Record", value: `${won}–${lost}` },
    { label: "Return", value: formatSignedMoney(returnCents), tone },
    { label: "Volume", value: formatCompactMoney(volumeCents) },
  ];
  return (
    <section aria-label="Your stats" className={cn("grid grid-cols-3 gap-2", className)}>
      {stats.map((s) => (
        <StatTile key={s.label} label={s.label} value={s.value} tone={s.tone} className="min-w-0 px-3.5" />
      ))}
    </section>
  );
}
