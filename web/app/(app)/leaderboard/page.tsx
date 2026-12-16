import { Leaderboard } from "@/components/storyline/Leaderboard";
import { loadLeaderboard } from "@/lib/load-leaderboard";
import { loadProfile } from "@/lib/load-profile";

// Why: a server component like My Picks, so the board is in the HTML on first paint and is read fresh each time the
// tab opens (STO-236). loading.tsx is the prefetched shell, so the tap still paints at once (STO-216).
export default async function LeaderboardPage() {
  // The layout shows the name screen when there is no profile; the page must not load anything for that user (STO-161).
  const profile = await loadProfile();
  if (!profile) return null;
  const rows = await loadLeaderboard();
  return <Leaderboard rows={rows} name={profile.displayName} />;
}
