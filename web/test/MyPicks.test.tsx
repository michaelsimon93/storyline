import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MyPicks } from "@/components/storyline/MyPicks";
import type { LoadedMyPicks } from "@/lib/load-my-picks";
import type { MyPickCard, MyPickRow } from "@/lib/my-picks";

import { ComingSoon } from "@/components/ComingSoon";
import { EmptyState } from "@/components/storyline/EmptyState";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

// A stand-in Realtime channel the tests can fire (same shape as StoryDeck.test.tsx).
const rt = vi.hoisted(() => ({
  filter: null as null | Record<string, string>,
  onUpdate: null as null | ((p: { new: Record<string, unknown> }) => void),
  channels: 0,
}));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const channel = {
      on(_t: string, filter: Record<string, string>, cb: (p: { new: Record<string, unknown> }) => void) { rt.filter = filter; rt.onUpdate = cb; return channel; },
      subscribe() { return channel; },
    };
    return { channel: () => { rt.channels++; return channel; }, removeChannel: () => Promise.resolve("ok") };
  },
}));

const NOW = Date.parse("2026-12-07T23:00:00Z");
const card = (over: Partial<MyPickCard> = {}): MyPickCard => ({
  id: "c1", market_id: "m1", player_id: "p1", team_id: 1, is_out: false, state: "open", lock_at: "2026-12-07T22:30:00Z", market_title: "Jayson Tatum: 25+ points",
  stat: "points", strike: 25, result: null, market_status: "open", yes_ask_cents: 58, no_ask_cents: 44, ...over,
});
const pick = (over: Partial<MyPickRow> = {}): MyPickRow => ({
  id: "k1", card_id: "c1", market_id: "m1", side: "yes", price_cents: 58, stake_cents: 500, status: "open", payout_cents: null, credit_id: null,
  created_at: "2026-12-07T22:00:00Z", settled_at: null, ...over,
});
const data = (picks: MyPickRow[], cards: MyPickCard[] = [card()]): LoadedMyPicks => ({
  loadedAt: NOW, picks, cards, players: [{ id: "p1", full_name: "Jayson Tatum", headshot_url: null }], teams: [{ id: 1, primary_color: "#007A33", secondary_color: "#BA9653" }],
});
const update = (over: Record<string, unknown>) =>
  act(() => rt.onUpdate!({ new: { id: "m1", yes_ask_cents: 58, no_ask_cents: 44, prices_updated_at: "2026-12-07T23:00:00Z", status: "open", result: null, ...over } }));

beforeEach(() => {
  refresh.mockClear();
  rt.filter = null; rt.onUpdate = null; rt.channels = 0;
});

describe("MyPicks (design.md §6)", () => {
  it("empty: 'No picks yet' and a way to today's stories", () => {
    render(<MyPicks data={data([], [])} />);
    expect(screen.getByRole("heading", { name: "No picks yet" })).toBeInTheDocument();
    expect(screen.getByText("Find a storyline you believe in and make the call.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open today's stories" })).toHaveAttribute("href", "/");
  });

  it("empty: uses the same frame as Leaders and the Stories empty states, so the tile sits at the same height", () => {
    // Michael (Dec 10): the tile sat lower on Picks than on Leaders. Each screen's frame must match exactly.
    const frame = (name: string | RegExp) => screen.getByRole("heading", { name }).closest("section")!.className;
    const { unmount } = render(<MyPicks data={data([], [])} />);
    const picks = frame("No picks yet");
    unmount();
    render(<><ComingSoon title="Leaderboard" line="x" /><EmptyState variant="no-games" /></>);
    expect(frame("Leaderboard coming soon")).toBe(picks);
    expect(frame("No games today")).toBe(picks);
  });

  it("opens with Record, Return and Volume (no avatar or name), then Tonight and Settled, each pick its own cell", () => {
    render(<MyPicks data={data([pick(), pick({ id: "k2", card_id: "c2", market_id: "m2", status: "won", payout_cents: 862, settled_at: "2026-12-07T22:50:00Z" })], [card(), card({ id: "c2", market_id: "m2", state: "settled", result: "yes" })])} />);
    // Michael (Dec 9): no avatar or name above the tiles; the stats block is the three tiles and nothing else.
    expect(screen.getByRole("region", { name: "Your stats" }).children).toHaveLength(3);
    expect(screen.getByText("Record").nextElementSibling).toHaveTextContent("1–0");
    // Return is settled only (the open $5 isn't counted); Volume counts every stake.
    expect(screen.getByText("Return").nextElementSibling).toHaveTextContent("+$3.62");
    expect(screen.getByText("+$3.62")).toHaveClass("text-win");
    expect(screen.getByText("Volume").nextElementSibling).toHaveTextContent("$10");
    expect(screen.queryByText("Open")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tonight" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Settled" })).toBeInTheDocument();
    expect(screen.getAllByTestId("pick-cell")).toHaveLength(2);
  });

  it("a net loss carries a minus sign and the loss color; even is unsigned and neutral", () => {
    const { unmount } = render(<MyPicks data={data([pick({ status: "lost", payout_cents: 0, settled_at: "2026-12-07T22:50:00Z" })], [card({ state: "settled", result: "no" })])} />);
    expect(screen.getByText("\u2212$5.00")).toHaveClass("text-loss");
    unmount();
    render(<MyPicks data={data([pick({ status: "void", payout_cents: 500, settled_at: "2026-12-07T22:50:00Z" })], [card({ state: "settled", result: "scalar" })])} />);
    expect(screen.getByText("Return").nextElementSibling).toHaveTextContent(/^\$0\.00$/);
    expect(screen.getByText("Return").nextElementSibling).toHaveClass("text-text");
  });

  it("listens only to the markets behind open picks", () => {
    render(<MyPicks data={data([pick(), pick({ id: "k2", card_id: "c2", market_id: "m2", status: "lost", payout_cents: 0 })], [card(), card({ id: "c2", market_id: "m2" })])} />);
    expect(rt.channels).toBe(1);
    expect(rt.filter!.filter).toBe("id=in.(m1)");
  });

  it("a live row's price ticks in place without a reload", () => {
    render(<MyPicks data={data([pick()])} />);
    expect(screen.getByText("Live · 58%")).toBeInTheDocument();
    update({ yes_ask_cents: 71 });
    expect(screen.getByText("Live · 71%")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("a result arriving reloads once, so the paid pick and the balance come back together", () => {
    render(<MyPicks data={data([pick()])} />);
    update({ status: "settled", result: "yes" });
    update({ status: "settled", result: "yes", yes_ask_cents: 99 });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("an upcoming pick turns live at its lock time without a reload", () => {
    vi.useFakeTimers({ now: NOW });
    render(<MyPicks data={data([pick()], [card({ lock_at: "2026-12-07T23:00:10Z" })])} />);
    expect(screen.getByText("$5 pays $8.62")).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(15_000); });
    expect(screen.getByText("Live · 58%")).toBeInTheDocument();
    vi.useRealTimers();
  });
});
