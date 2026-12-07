import { EmptyState } from "@/components/storyline/EmptyState";
import { ViewSwitch } from "@/components/storyline/ViewSwitch";
import { StoryDeck } from "@/components/storyline/StoryDeck";
import { loadDeck } from "@/lib/load-deck";
import { loadProfile } from "@/lib/load-profile";

// Why: a server component, so today's cards arrive in the HTML and the first card paints without waiting for
// JavaScript (STO-16, spec §8). The designed waiting, running-late and no-games screens are STO-18; until then an
// empty slate shows one plain line instead of a blank screen or a crash.
export default async function CardsPage() {
  // The layout shows the name screen when there is no profile. The page runs alongside it, so it must not load
  // cards for that user: a failure here would replace the name screen and lock new users out (STO-161).
  if (!(await loadProfile())) return null;
  const deck = await loadDeck();
  return (
    <section>
      {deck.cards.length === 0 ? (
        <EmptyState variant="waiting" />
      ) : (
        <>
          <ViewSwitch picked={deck.picksToday} total={deck.cards.length} />
          {/* Reserved for the claim strip (design.md §6, STO-22), so adding it doesn't shift the deck. */}
          <div className="min-h-11" />
          <StoryDeck deck={deck} />
        </>
      )}
    </section>
  );
}
