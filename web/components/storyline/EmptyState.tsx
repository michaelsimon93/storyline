import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { MessageIcon, MessageScreen } from "@/components/storyline/MessageScreen";

// Why: empty states replace the carousel and never show an error or a blank screen (design.md §3). Three
// situations, each with its own words, plus a one-day Christmas Eve screen (STO-246). Layout follows the canvas
// board "Storylines running late" (STO-196): an icon tile, headline and line centered between the header and the
// tab bar, like the Leaders coming-soon screen.
// The canvas draws a gold clock; gold is reserved (§2), so the icon is neutral. No copy names a publish time: the
// schedule moves (STO-194), and the waiting state shows until STO-18 picks a state by time. No claim box here: the
// claim lives in the header (§6, STO-22). The frame is shared with My Picks and Leaders (MessageScreen).
export type EmptyStateVariant = "waiting" | "running-late" | "no-games" | "christmas-eve";

const COPY: Record<EmptyStateVariant, { headline: string; line: string; openPicks?: boolean }> = {
  waiting: { headline: "Today's storylines are on the way", line: "Fresh stories drop every morning. Check back soon." },
  "running-late": {
    headline: "Today's storylines are running late",
    line: "We're still picking tonight's best stories. Check back soon. They'll show up here on their own.",
    openPicks: true,
  },
  "no-games": { headline: "No games today", line: "Back tomorrow." },
  // Michael picked this copy (Dec 17, STO-246; canvas board XmasC). Sport-agnostic, like every screen outside a card.
  "christmas-eve": {
    headline: "No games, just eggnog",
    line: "Close the app, hug your people, eat something you'll regret. Tomorrow's stories will be under the tree in the morning. Merry Christmas Eve!",
  },
};

/** Christmas Eve is a storyline day ("2026-12-24") whose month and day are 12-24, in any year. */
export function isChristmasEve(day: string): boolean {
  return day.slice(5) === "12-24";
}

// Why fixed positions: the snow is decoration, so it must look the same on every load and never move (design.md §2
// Motion: nothing loops). Percentages of a box that ends just under the tile, keeping clear of the text column.
const SNOW: ReadonlyArray<[left: number, top: number, size: number, opacity: number]> = [
  [91, 47, 3, 1], [20, 80, 3, 1], [61, 19, 3, 0.7], [16, 54, 4, 1], [6, 98, 3, 1], [73, 65, 3, 0.5], [82, 6, 2, 0.5],
  [86, 60, 3, 0.7], [46, 28, 3, 0.5], [70, 32, 2, 1], [30, 7, 2, 0.7], [12, 29, 2, 0.5], [83, 0, 2, 0.5], [40, 7, 4, 0.5],
  [77, 27, 2, 0.7], [75, 12, 2, 1], [12, 6, 3, 0.5], [67, 19, 3, 0.5], [97, 77, 3, 1], [39, 39, 2, 0.5], [28, 97, 3, 0.7],
  [98, 2, 2, 0.7], [98, 60, 3, 0.5], [6, 15, 3, 0.7], [3, 61, 2, 0.7], [9, 9, 3, 1], [25, 60, 2, 1], [85, 18, 2, 0.7],
  [89, 82, 2, 1], [20, 74, 3, 0.5], [68, 39, 3, 1], [10, 5, 2, 0.5], [51, 26, 4, 1], [40, 42, 3, 0.7],
];

function Snow() {
  return (
    <div
      aria-hidden="true"
      data-testid="snow"
      className="pointer-events-none absolute inset-x-0 -top-12 -z-10"
      // Same top padding as MessageScreen, so the snow ends just under the tile on every phone height.
      style={{ height: "calc(max(0px, (100dvh - 12rem - 21rem) / 2) + 12rem)" }}
    >
      {SNOW.map(([left, top, size, opacity]) => (
        <span
          key={`${left}-${top}`}
          className="absolute rounded-full bg-snow"
          style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, opacity }}
        />
      ))}
    </div>
  );
}

function Icon({ variant }: { variant: EmptyStateVariant }) {
  if (variant === "christmas-eve") {
    // The tree strokes in --holiday (the tile's text color); ornaments reuse YES, NO and gold light; the star is
    // gold (design.md §2 gold list). A faint gold glow, no motion.
    return (
      <span className="[filter:var(--holiday-glow)]">
        <MessageIcon>
          <path d="M12 6.5 15.8 10.6H14.3L17.6 14.4H16L19.4 18.5H4.6L8 14.4H6.4L9.7 10.6H8.2Z" />
          <path d="M12 18.5v3" />
          <circle cx="10.6" cy="12.6" r="0.95" className="fill-yes-text stroke-none" />
          <circle cx="13.4" cy="15.9" r="0.95" className="fill-no-text stroke-none" />
          <circle cx="9.4" cy="16.6" r="0.95" className="fill-reward-light stroke-none" />
          <circle cx="14.2" cy="12.2" r="0.95" className="fill-reward-light stroke-none" />
          <circle cx="12" cy="9.9" r="0.95" className="fill-no-text stroke-none" />
          <path
            d="M12 1 12.65 2.71 14.47 2.8 13.05 3.94 13.53 5.7 12 4.7 10.47 5.7 10.95 3.94 9.53 2.8 11.35 2.71Z"
            className="fill-reward stroke-reward-light"
            strokeWidth="0.8"
          />
        </MessageIcon>
      </span>
    );
  }
  return (
    <MessageIcon>
      {variant === "no-games" ? (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M16 3v4" />
          <path d="M8 3v4" />
          <path d="M3 11h18" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </>
      )}
    </MessageIcon>
  );
}

export function EmptyState({
  variant,
  slateLine,
  className,
}: {
  variant: EmptyStateVariant;
  /** Waiting only: today's slate, e.g. "9 games tonight · first game 7:00 PM". Replaces the line when given. */
  slateLine?: string;
  className?: string;
}) {
  const { headline, line, openPicks } = COPY[variant];
  return (
    <MessageScreen
      data-variant={variant}
      className={className}
      tone={variant === "christmas-eve" ? "holiday" : "neutral"}
      backdrop={variant === "christmas-eve" && <Snow />}
      icon={<Icon variant={variant} />}
      headline={headline}
      line={(variant === "waiting" && slateLine) || line}
      action={
        openPicks && (
          <Link href="/picks" className={buttonVariants({ variant: "secondary" })}>
            See my open picks
          </Link>
        )
      }
    />
  );
}
