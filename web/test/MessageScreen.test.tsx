import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ComingSoon } from "@/components/ComingSoon";
import { EmptyState } from "@/components/storyline/EmptyState";
import { MyPicks } from "@/components/storyline/MyPicks";
import type { LoadedMyPicks } from "@/lib/load-my-picks";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

const empty: LoadedMyPicks = { loadedAt: Date.parse("2026-12-07T23:00:00Z"), picks: [], cards: [], players: [], teams: [], games: [], maxPriceAgeSeconds: 0 };

it("My Picks empty, Leaders and the Stories empty states share one frame, so the tile sits at the same height", () => {
  // Michael (Dec 10, STO-225): the tile sat lower on Picks than on Leaders. Each screen's frame must match exactly.
  const frame = (name: string) => screen.getByRole("heading", { name }).closest("section")!.className;
  const { unmount } = render(<MyPicks data={empty} />);
  const picks = frame("No picks yet");
  unmount();
  render(
    <>
      <ComingSoon title="Leaderboard" line="x" />
      <EmptyState variant="no-games" />
    </>,
  );
  expect(frame("Leaderboard coming soon")).toBe(picks);
  expect(frame("No games today")).toBe(picks);
});
