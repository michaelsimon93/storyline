import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { MessageIcon, MessageScreen } from "@/components/storyline/MessageScreen";

// Why: empty states replace the carousel and never show an error or a blank screen (design.md §3). Three
// situations, each with its own words. Layout follows the canvas board "Storylines running late" (STO-196): an icon
// tile, headline and line centered between the header and the tab bar, like the Leaders coming-soon screen.
// The canvas draws a gold clock; gold is reserved (§2), so the icon is neutral. No copy names a publish time: the
// schedule moves (STO-194), and the waiting state shows until STO-18 picks a state by time. No claim box here: the
// claim lives in the header (§6, STO-22). The frame is shared with My Picks and Leaders (MessageScreen).
export type EmptyStateVariant = "waiting" | "running-late" | "no-games";

const COPY: Record<EmptyStateVariant, { headline: string; line: string; openPicks?: boolean }> = {
  waiting: { headline: "Today's storylines are on the way", line: "Fresh stories drop every morning. Check back soon." },
  "running-late": {
    headline: "Today's storylines are running late",
    line: "We're still picking tonight's best stories. Check back soon. They'll show up here on their own.",
    openPicks: true,
  },
  "no-games": { headline: "No games today", line: "Back tomorrow." },
};

function Icon({ variant }: { variant: EmptyStateVariant }) {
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
