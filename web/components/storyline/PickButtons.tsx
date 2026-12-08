import { Button } from "@/components/ui/button";
import { formatPct } from "@/lib/money";
import { cn } from "@/lib/utils";

// Why: price first, and each button's width follows its own side's price (design.md §3, §4). The 4px gap shows
// the divider behind it: gold while a pick can still be made or has been made, `--divider-idle` when nothing
// can be picked. A null price shows "—" (a card that never had a price, Paused). `dimmed` is a disabled pair that also fades,
// for cards past tip-off where the user never picked, so they read as closed rather than broken. Picks are
// final (design.md §8), so a picked pair is disabled too and keeps its chosen side filled. No ✓: the fill alone marks the
// pick (Michael, Dec 8), and it doesn't lean on color, since the chosen side is solid with larger text while the other is
// greyed (§7). Don't shrink the picked label: with the ✓ gone, size and fill are the only non-hue cues.
// aria-pressed tells screen readers. The picked label is 19px bold (large text): --text is 3.64:1 on --yes and
// 4.03:1 on --no, so §7 forbids small text there, while §4 asks for 15px; the two disagree and large-when-picked
// satisfies both (design.md §8, STO-43).
export type Side = "yes" | "no";

export interface PickButtonsProps {
  yesCents: number | null;
  noCents: number | null;
  /** The user's pick. Both buttons are disabled and the chosen one stays filled. */
  picked?: Side | null;
  /** `open`: both enabled. `disabled`: greyed. `dimmed`: greyed and faded. Ignored once `picked` is set. */
  mode?: "open" | "disabled" | "dimmed";
  /** Final cards hide prices and show the side label alone. */
  showPrices?: boolean;
  onPick?: (side: Side) => void;
  className?: string;
}

const SIDE_CLASS: Record<Side, string> = {
  yes: "disabled:aria-pressed:border-yes disabled:aria-pressed:bg-yes disabled:aria-pressed:text-text",
  no: "disabled:aria-pressed:border-no disabled:aria-pressed:bg-no disabled:aria-pressed:text-text",
};

export function PickButtons({ yesCents, noCents, picked = null, mode = "open", showPrices = true, onPick, className }: PickButtonsProps) {
  const disabled = mode !== "open" || picked !== null;
  const prices: Record<Side, number | null> = { yes: yesCents, no: noCents };
  const idle = disabled && picked === null;

  return (
    <div
      data-mode={picked ? "picked" : mode}
      className={cn(
        "flex h-[50px] gap-1 rounded-control",
        idle ? "bg-divider-idle" : "bg-reward",
        mode === "dimmed" && picked === null && "opacity-55",
        className,
      )}
    >
      {(["yes", "no"] as const).map((side) => {
        const price = prices[side];
        const isPicked = picked === side;
        return (
          <Button
            key={side}
            variant={side}
            shape="control"
            disabled={disabled}
            aria-pressed={isPicked}
            onClick={() => onPick?.(side)}
            // flex-grow is the price, so a 70% side is wider than a 30% one (equal when a price is missing).
            // min-w-fit: never narrower than its own content, so a picked 24% side keeps its label inside (STO-185).
            style={{ flexGrow: price ?? 50, flexBasis: 0 }}
            className={cn(
              "h-full min-w-fit gap-2 px-3 py-0",
              // Rounded here, not clipped by the wrapper, so the focus ring (design.md §7) isn't cut off.
              side === "yes" ? "rounded-l-control rounded-r-[6px]" : "rounded-r-control rounded-l-[6px]",
              SIDE_CLASS[side],
            )}
          >
            {showPrices && (
              <span className="font-display text-2xl font-extrabold">{price === null ? "—" : formatPct(price)}</span>
            )}
            <span className={cn("font-display font-bold tracking-[0.06em] uppercase", isPicked ? "text-[19px]" : "text-[15px]")}>{side.toUpperCase()}</span>
          </Button>
        );
      })}
    </div>
  );
}
