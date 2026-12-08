import { cn } from "@/lib/utils";

// Why: the brand mark from the design canvas's first-open screen: a gold open book (one of gold's reserved uses,
// design.md §2) beside "STORYLINE" in the card display face. A book, not the bolt, so the brand reads as
// "stories" and the bolt stays the cards' hook icon (STO-195). Its own component so a header or share card can
// reuse it. The book is decorative; the word carries the name.
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="text-reward">
        <path d="M12 7v14" />
        <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
      </svg>
      <span className="font-display text-[22px] leading-none font-extrabold tracking-[0.08em] text-text uppercase">Storyline</span>
    </span>
  );
}
