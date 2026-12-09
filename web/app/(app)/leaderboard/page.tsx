import { LeadersComingSoon } from "@/components/LeadersComingSoon";

// Why (STO-216): no data load here. The name comes from the layout's profile through ProfileProvider, so the tab
// costs no database calls and its prefetched loading state (loading.tsx) is the finished screen.
export default function LeaderboardPage() {
  return <LeadersComingSoon />;
}
