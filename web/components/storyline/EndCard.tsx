import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { StatTile } from "./StatTile";

// Why: the 11th slot in the loop (design.md §3, STO-16). "Seen" means the card was the active card on this
// device today, so "done" is seen all 10, not picked all 10. Gold is allowed here: the end card is one of the
// places `--reward` is reserved for. Shortcuts show at most 3 unseen cards, then "+N more".
export const MAX_SHORTCUTS = 3;

export type EndCardProps = { className?: string } & (
  | {
      variant: "some-unseen";
      /** Cards not yet seen today. */
      unseenCount: number;
      shortcuts: { id: string; label: string }[];
      onSelect?: (id: string) => void;
    }
  | { variant: "all-seen"; picksToday: number; ifAllHitCents: number; onTrack?: () => void }
);

export function EndCard(props: EndCardProps) {
  const frame =
    "flex h-[488px] w-[300px] shrink-0 flex-col justify-center gap-4 rounded-card border border-reward-border bg-reward-deep p-6 text-center shadow-card";

  if (props.variant === "all-seen") {
    return (
      <section data-variant="all-seen" aria-label="End of today's storylines" className={cn(frame, props.className)}>
        <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">All caught up</h2>
        <div className="flex gap-3">
          <StatTile label="Picks today" value={String(props.picksToday)} />
          <StatTile label="If all hit" value={formatMoney(props.ifAllHitCents)} />
        </div>
        <Button variant="reward" onClick={props.onTrack}>
          Track my picks
        </Button>
      </section>
    );
  }

  const shown = props.shortcuts.slice(0, MAX_SHORTCUTS);
  const more = props.unseenCount - shown.length;
  return (
    <section data-variant="some-unseen" aria-label="End of today's storylines" className={cn(frame, props.className)}>
      <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">
        {props.unseenCount} {props.unseenCount === 1 ? "storyline" : "storylines"} left
      </h2>
      <ul className="flex flex-col gap-2">
        {shown.map((s) => (
          <li key={s.id}>
            <Button variant="secondary" shape="control" className="w-full min-w-0 justify-start" onClick={() => props.onSelect?.(s.id)}>
              <span className="truncate">{s.label}</span>
            </Button>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-[13px] text-text-3">+{more} more</p>}
    </section>
  );
}
