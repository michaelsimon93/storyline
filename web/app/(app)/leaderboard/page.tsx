import { ComingSoon } from "@/components/ComingSoon";
import { loadProfile } from "@/lib/load-profile";

// Why: a server component so the user's name is in the line on first paint. loadProfile() is cached per request,
// so this reuses the layout's query (STO-161). The layout shows the name screen when there's no profile.
export default async function LeaderboardPage() {
  const profile = await loadProfile();
  if (!profile) return null;
  return (
    <ComingSoon
      title="Leaderboard"
      line={`Coming soon, and ${profile.displayName} will be on it. Keep making picks: your record counts from day one.`}
    />
  );
}
