import { EmptyState, isChristmasEve } from "@/components/storyline/EmptyState";
import { StoryDeck } from "@/components/storyline/StoryDeck";
import { loadDeck } from "@/lib/load-deck";
import { loadProfile } from "@/lib/load-profile";

// Why: a server component, so today's cards arrive in the HTML and the first card paints without waiting for
// JavaScript (STO-16, spec §8). Choosing between the waiting, running-late and no-games screens is STO-18; until then
// an empty slate shows the waiting screen instead of a blank screen or a crash. On Christmas Eve (STO-246) an empty
// slate shows the holiday screen instead; a Dec 24 with cards still shows the cards.
export default async function CardsPage() {
  // The layout shows the name screen when there is no profile. The page runs alongside it, so it must not load
  // cards for that user: a failure here would replace the name screen and lock new users out (STO-161).
  if (!(await loadProfile())) return null;
  const deck = await loadDeck();
  return (
    <section>
      {deck.cards.length === 0 ? (
        <EmptyState variant={isChristmasEve(deck.day) ? "christmas-eve" : "waiting"} />
      ) : (
        <StoryDeck deck={deck} />
      )}
    </section>
  );
}
