import { formatCompactMoney, formatSignedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { initials } from "./AvatarButton";
import { StatTile } from "./StatTile";

// Why (STO-213, Michael Dec 8): My Picks opens like a profile, the user's name over their three numbers. The numbers
// stay in StatTiles (Michael kept the tiles; only the stats changed), the same tile as the profile sheet and end card.
// - Record: settled won–lost, voids left out (the same count as the profile sheet).
// - Return: the settled net, signed and colored (+ in --win, − in --loss). The only signed amount in the app (design.md §4):
//   a running total has no word like Won or Lost to carry its direction, and the sign is the cue that isn't color (§7).
// - Volume: every stake, open and settled. Compact past $1,000 ("$1.5K") so three columns never wrap.
// The avatar is the header avatar's neutral disc, larger; gold stays reserved (§2).
export function PicksProfile({
  name,
  won,
  lost,
  returnCents,
  volumeCents,
  className,
}: {
  name: string;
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
    <section aria-label="Your stats" className={cn("flex flex-col gap-4", className)}>
      <div className="flex min-w-0 items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-16 shrink-0 place-items-center rounded-pill border border-border bg-surface-raised text-[22px] leading-none font-semibold text-text"
        >
          {initials(name)}
        </span>
        <h2 className="min-w-0 truncate text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">{name}</h2>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {stats.map((s) => (
          <StatTile key={s.label} label={s.label} value={s.value} tone={s.tone} className="min-w-0 px-3.5" />
        ))}
      </div>
    </section>
  );
}
