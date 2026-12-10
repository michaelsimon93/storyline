import { StoryCard } from "@/components/storyline/StoryCard";

// Why (STO-216): with a loading.tsx, Next prefetches each tab's shell, so a tap moves the tab highlight and paints
// this skeleton at once while the cards load. Without it the screen froze for the whole server render (~1s).
// The card skeleton is design.md §3's Loading state, centered where card 1 sits.
// story-card-size gives it the same height as the real card (STO-223), so nothing jumps when the cards arrive.
export default function StoriesLoading() {
  return (
    <div className="story-card-size flex justify-center pt-4 pb-1">
      <StoryCard state="loading" />
    </div>
  );
}
