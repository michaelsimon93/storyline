import { cn } from "@/lib/utils";

// Why: the brand mark from the design canvas's first-open screen: the gold bolt (one of gold's reserved uses,
// design.md §2) beside "STORYLINE" in the card display face. Its own component so a header or share card can
// reuse it. The bolt is decorative; the word carries the name.
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="text-reward">
        <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
      </svg>
      <span className="font-display text-[22px] leading-none font-extrabold tracking-[0.08em] text-text uppercase">Storyline</span>
    </span>
  );
}
