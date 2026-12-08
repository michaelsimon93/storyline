import { MyPicks } from "@/components/storyline/MyPicks";
import { loadMyPicks } from "@/lib/load-my-picks";
import { loadProfile } from "@/lib/load-profile";

// Why: a server component, like Stories, so the list is in the HTML on first paint and is read fresh each time the
// tab opens; that's how a pick placed on Stories shows up here without a manual refresh (STO-19).
export default async function PicksPage() {
  // The layout shows the name screen when there is no profile; the page must not load anything for that user (STO-161).
  if (!(await loadProfile())) return null;
  const data = await loadMyPicks();
  return (
    <section className="flex flex-col gap-4 pt-4">
      <h1 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em]">My picks</h1>
      <MyPicks data={data} />
    </section>
  );
}
