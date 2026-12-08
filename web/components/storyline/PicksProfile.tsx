import { formatCompactMoney, formatSignedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { initials } from "./AvatarButton";

// Why (STO-213, Michael Dec 8): My Picks opens like a profile, the user's name and their three numbers, instead of
// three boxed tiles. Inline stats (label over value) read as "you", where tiles read as a dashboard.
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
  const tone = returnCents > 0 ? "text-win" : returnCents < 0 ? "text-loss" : "text-text";
  const stats: { label: string; value: string; className?: string }[] = [
    { label: "Record", value: `${won}–${lost}` },
    { label: "Return", value: formatSignedMoney(returnCents), className: tone },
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
      <dl className="grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="flex min-w-0 flex-col gap-1">
            <dt className="text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">{s.label}</dt>
            <dd className={cn("font-display text-[28px] leading-none font-extrabold text-text", s.className)}>{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
