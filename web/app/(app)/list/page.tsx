import { ViewSwitch } from "@/components/storyline/ViewSwitch";
import { loadDeck } from "@/lib/load-deck";
import { loadProfile } from "@/lib/load-profile";

// Why: the List view of Stories ships after v1 (design.md §3, §6). Until then it keeps the Stories header and the
// Cards | List row, so you can switch back, and says so in one line (STO-171).
export default async function ListPage() {
  // Same guard as the Cards page: no cards for someone who still has to pick a name (STO-161).
  if (!(await loadProfile())) return null;
  const deck = await loadDeck();
  return (
    <section>
      <ViewSwitch current="list" picked={deck.picksToday} total={deck.cards.length} />
      <p className="pt-24 text-center text-text-muted">List coming soon</p>
    </section>
  );
}
