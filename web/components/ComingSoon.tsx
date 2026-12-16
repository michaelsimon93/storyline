import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { MessageIcon, MessageScreen } from "@/components/storyline/MessageScreen";

// Why: the coming-soon screen, now the Leaders tab's Wins and Volume tabs (design.md §6, STO-193, STO-236). The headline is the
// §5 fixed string "[Feature] coming soon", split over two lines (Michael Dec 7); the header row keeps the screen title as
// the <h1> (STO-172), so this is an <h2>. The trophy is gold on a reward tile (§2 lists it as a gold use; Michael Dec 7:
// it needed pop). The button sends people back to the one thing they can do today, like the My Picks empty state.
// The frame is shared with every empty state, so the tile sits at the same height on every tab (MessageScreen).
export function ComingSoon({ title, line, className }: { title: string; line: string; className?: string }) {
  return (
    <MessageScreen
      className={className}
      tone="reward"
      icon={<TrophyIcon />}
      // Two lines; the space between the spans keeps the accessible name "Leaderboard coming soon".
      headline={
        <>
          <span className="block">{title}</span> <span className="block">coming soon</span>
        </>
      }
      line={line}
      action={
        <Link href="/" className={buttonVariants({ variant: "primary" })}>
          Open today&apos;s stories
        </Link>
      }
    />
  );
}

/** The Leaders trophy, shared by the coming-soon tabs and the empty board (STO-236). */
export function TrophyIcon() {
  return (
    <MessageIcon>
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
      <path d="M17 5h3v2a3 3 0 0 1-3 3" />
      <path d="M7 5H4v2a3 3 0 0 0 3 3" />
    </MessageIcon>
  );
}
