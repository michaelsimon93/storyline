import { AppHeader } from "@/components/AppHeader";
import { TabBar } from "@/components/TabBar";
import { WelcomeScreen } from "@/components/storyline/WelcomeScreen";
import { suggestName } from "@/lib/display-name";
import { loadProfile } from "@/lib/load-profile";
import { createProfileAction, renameAction } from "../actions";

// Why: the server decides gate or app from the cookie session, so there is no flash of cards before the
// name screen (STO-35). The dev catalog lives outside this group and needs no user.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await loadProfile();
  if (!profile) {
    return (
      <main className="mx-auto max-w-[390px] px-6 pt-[env(safe-area-inset-top)]">
        <WelcomeScreen suggestion={suggestName()} onSubmit={createProfileAction} />
      </main>
    );
  }
  return (
    <>
      <main className="mx-auto max-w-[390px] px-6 pt-[env(safe-area-inset-top)] pb-28">
        <AppHeader name={profile.displayName} balanceCents={profile.balanceCents} onRename={renameAction} />
        {children}
      </main>
      <TabBar />
    </>
  );
}
