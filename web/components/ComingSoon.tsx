import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

// Why: the Leaders tab's v1 screen (design.md §6, canvas "Leaderboard coming soon", STO-193). The headline is the
// §5 fixed string "[Feature] coming soon", split over two lines (Michael Dec 7); the header row keeps the screen title as
// the <h1> (STO-172), so this is
// an <h2>. The trophy is gold on a reward tile (§2 lists it as a gold use; Michael Dec 7: it needed pop). The button
// sends people back to the one thing they can do today, like the My Picks empty state. The tile uses the card
// radius (22px), the token nearest the canvas's 24px. min-h centers it between header and tab bar: 12rem covers the
// header row (pt-3 + 48px) and main's pb-28 (112px) with ~20px to spare, so a short phone never scrolls.
export function ComingSoon({ title, line }: { title: string; line: string }) {
  return (
    <section className="flex min-h-[calc(100dvh-12rem)] flex-col items-center justify-center gap-5 px-4 text-center">
      <div aria-hidden="true" className="flex size-[88px] items-center justify-center rounded-card border border-reward-border bg-reward-soft text-reward">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 21h8" />
          <path d="M12 17v4" />
          <path d="M7 4h10v5a5 5 0 0 1-10 0z" />
          <path d="M17 5h3v2a3 3 0 0 1-3 3" />
          <path d="M7 5H4v2a3 3 0 0 0 3 3" />
        </svg>
      </div>
      <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">
        {/* Two lines; the space between the spans keeps the accessible name "Leaderboard coming soon". */}
        <span className="block">{title}</span> <span className="block">coming soon</span>
      </h2>
      <p className="max-w-[290px] text-sm leading-normal text-text-3">{line}</p>
      <Link href="/" className={buttonVariants({ variant: "primary" })}>
        Open today&apos;s stories
      </Link>
    </section>
  );
}
