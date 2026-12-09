import { BalanceProvider } from "@/components/BalanceProvider";
import { ClaimProvider } from "@/components/ClaimProvider";
import { ProfileProvider } from "@/components/ProfileProvider";
import { AppHeader } from "@/components/AppHeader";
import { TabBar } from "@/components/TabBar";
import { WelcomeScreen } from "@/components/storyline/WelcomeScreen";
import { suggestName } from "@/lib/display-name";
import { loadStorylineDay } from "@/lib/day";
import { loadClaimStatus } from "@/lib/load-claim";
import { loadProfile } from "@/lib/load-profile";
import { loadRecord } from "@/lib/record";
import { createProfileAction } from "../actions";

// Why: the server decides gate or app from the cookie session, so there is no flash of cards before the
// name screen (STO-35). The dev catalog lives outside this group and needs no user. ProfileProvider hands the name to
// screens that need nothing else (Leaders, STO-216). The date and record load alongside the profile, not after it:
// both fail soft, so starting them for someone on the name screen costs a read and risks nothing. The claim's status
// (STO-22) loads the same way; for someone with no profile it is simply empty.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [profile, day, record, claim] = await Promise.all([loadProfile(), loadStorylineDay(), loadRecord(), loadClaimStatus()]);
  if (!profile) {
    return (
      <main className="mx-auto max-w-[390px] px-6 pt-[env(safe-area-inset-top)]">
        <WelcomeScreen suggestion={suggestName()} onSubmit={createProfileAction} />
      </main>
    );
  }
  return (
    <ProfileProvider displayName={profile.displayName}>
      <BalanceProvider serverCents={profile.balanceCents}>
        <ClaimProvider status={claim}>
          <main className="mx-auto max-w-[390px] px-6 pt-[env(safe-area-inset-top)] pb-28">
            <AppHeader
              name={profile.displayName}
              balanceCents={profile.balanceCents}
              since={profile.createdAt}
              record={record}
              day={day}
            />
            {children}
          </main>
          <TabBar />
        </ClaimProvider>
      </BalanceProvider>
    </ProfileProvider>
  );
}
