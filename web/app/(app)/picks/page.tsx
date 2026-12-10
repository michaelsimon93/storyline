import { MyPicks } from "@/components/storyline/MyPicks";
import { loadMyPicks } from "@/lib/load-my-picks";
import { loadProfile } from "@/lib/load-profile";

// Why: a server component, like Stories, so the list is in the HTML on first paint and is read fresh each time the
// tab opens; that's how a pick placed on Stories shows up here without a manual refresh (STO-19).
export default async function PicksPage() {
  // The layout shows the name screen when there is no profile; the page must not load anything for that user (STO-161).
  const profile = await loadProfile();
  if (!profile) return null;
  const data = await loadMyPicks();
  // No wrapper: the empty state's frame must start right under the header, like Leaders and Stories (STO-225).
  return <MyPicks data={data} />;
}
