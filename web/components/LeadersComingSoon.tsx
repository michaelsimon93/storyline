"use client";

import { ComingSoon } from "@/components/ComingSoon";
import { useDisplayName } from "@/components/ProfileProvider";

// The Leaders tab's v1 screen with the user's name in the line (STO-193). The name comes from the layout's profile
// (STO-216), so this screen needs nothing from the server and paints the moment the tab is tapped.
export function LeadersComingSoon() {
  const name = useDisplayName();
  if (!name) return null; // outside the app layout: the name screen is all that shows
  return (
    <ComingSoon
      title="Leaderboard"
      line={`Don't worry, ${name} will be on it. Keep making picks: your stats count from day one.`}
    />
  );
}
