import { StoryDeck } from "@/components/storyline/StoryDeck";
import { loadDeck } from "@/lib/load-deck";

// Why: a server component, so today's cards arrive in the HTML and the first card paints without waiting for
// JavaScript (STO-16, spec §8). The designed waiting, running-late and no-games screens are STO-18; until then an
// empty slate shows one plain line instead of a blank screen or a crash.
export default async function CardsPage() {
  const deck = await loadDeck();
  return (
    <section className="pt-2">
      <h1 className="pb-1 font-display text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">Today&apos;s Storylines</h1>
      {deck.cards.length === 0 ? (
        <p className="pt-12 text-center text-text-muted">No storylines yet. Check back soon.</p>
      ) : (
        <StoryDeck deck={deck} />
      )}
    </section>
  );
}
