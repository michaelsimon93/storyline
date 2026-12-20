import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MyPicks } from "@/components/storyline/MyPicks";
import type { LoadedMyPicks } from "@/lib/load-my-picks";
import type { FeedRow } from "@/lib/deck";
import type { MyPickRow } from "@/lib/my-picks";
import { TAB_ICONS } from "@/lib/tabs";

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
const card = (over: Partial<FeedRow> = {}): FeedRow => ({
  id: "c1", market_id: "m1", player_id: "p1", team_id: 1, is_out: false, state: "open", lock_at: "2026-12-07T22:30:00Z", market_title: "Jayson Tatum: 25+ points",
  stat: "points", strike: 25, result: null, market_status: "open", yes_ask_cents: 58, no_ask_cents: 44,
  sort_key: 1, subject: "player", game_id: "g1", blurb: "Tatum has cleared 25 in four straight.", storyline_type: "hot_streak",
  tip_off_at: "2026-12-07T22:30:00Z", prices_updated_at: "2026-12-07T22:59:30Z", ...over,
});
const pick = (over: Partial<MyPickRow> = {}): MyPickRow => ({
  id: "k1", card_id: "c1", market_id: "m1", side: "yes", price_cents: 58, stake_cents: 500, status: "open", payout_cents: null, credit_id: null,
  created_at: "2026-12-07T22:00:00Z", settled_at: null, ...over,
});
const data = (picks: MyPickRow[], cards: FeedRow[] = [card()]): LoadedMyPicks => ({
  loadedAt: NOW, picks, cards,
  players: [{ id: "p1", full_name: "Jayson Tatum", headshot_url: null, jersey_number: "0" }],
  teams: [{ id: 1, abbr: "BOS", primary_color: "#007A33", secondary_color: "#BA9653" }, { id: 2, abbr: "PHI", primary_color: "#006BB6", secondary_color: "#ED174C" }],
  games: [{ id: "g1", home_team_id: 1, away_team_id: 2 }],
  maxPriceAgeSeconds: 120,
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

  it("empty: the tile draws the Picks tab's icon, so the screen matches its tab (STO-226)", () => {
    const { container } = render(<MyPicks data={data([], [])} />);
    const paths = [...container.querySelectorAll("svg path")].map((p) => p.getAttribute("d"));
    expect(paths).toEqual([...TAB_ICONS["/picks"]]);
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

  it("tapping a settled pick opens its sheet: the story card, the receipt and when it was made (STO-251)", async () => {
    const won = pick({ status: "won", payout_cents: 862, settled_at: "2026-12-08T05:00:00Z" });
    render(<MyPicks data={data([won], [card({ state: "settled", result: "yes", market_status: "settled" })])} />);
    expect(screen.queryByTestId("pick-sheet")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Jayson Tatum/ }));
    const sheet = await screen.findByTestId("pick-sheet");
    expect(sheet).toHaveAttribute("data-halo", "win");
    expect(within(sheet).getByRole("heading", { name: "BOS vs PHI" })).toBeInTheDocument();
    expect(within(sheet).getByText("Tatum has cleared 25 in four straight.")).toBeInTheDocument();
    expect(within(sheet).getByText("+$3.62")).toBeInTheDocument();
    expect(within(sheet).getByText("Picked YES at 58% · Mon, Dec 7 · 5:00 PM ET")).toBeInTheDocument();
    // The tiles carry the money, so the card's "WON · $8.62" footer is dropped.
    expect(within(sheet).queryByText(/WON ·/)).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    // vaul keeps the sheet mounted for its slide-down, marked closed.
    await vi.waitFor(() => expect(screen.getByTestId("pick-sheet")).toHaveAttribute("data-state", "closed"));
  });

  it("a lost pick's sheet gets the loss halo and a negative Return", async () => {
    const lost = pick({ status: "lost", payout_cents: 0, settled_at: "2026-12-08T05:00:00Z" });
    render(<MyPicks data={data([lost], [card({ state: "settled", result: "no", market_status: "settled" })])} />);
    await userEvent.click(screen.getByRole("button", { name: /Jayson Tatum/ }));
    const sheet = await screen.findByTestId("pick-sheet");
    expect(sheet).toHaveAttribute("data-halo", "loss");
    expect(within(sheet).getByText("−$5.00")).toBeInTheDocument();
  });

  it("an open pick's sheet keeps the card's live buttons and reads Return Pending", async () => {
    render(<MyPicks data={data([pick()])} />);
    await userEvent.click(screen.getByRole("button", { name: /Jayson Tatum/ }));
    const sheet = await screen.findByTestId("pick-sheet");
    expect(sheet).toHaveAttribute("data-halo", "none");
    expect(within(sheet).getByText("Pending")).toBeInTheDocument();
    expect(within(sheet).getByText("Pays")).toBeInTheDocument();
  });

  it("a live pick's sheet opens on the same stats side as Stories, and streams that game while open (STO-256)", async () => {
    const live = {
      games: [{ game_id: "g1", home_score: 60, away_score: 55, period_label: "Q3", phase: "live" as const, clock: null, checked_at: "2026-12-07T22:59:30Z" }],
      players: [{ game_id: "g1", player_id: "p1", played: true, minutes: 24, points: 18, rebounds: 4, assists: 3, offensive_rebounds: 1, blocks: 0, fouls: 2, fg_made: 7, fg_attempted: 14, threes_made: 2, threes_attempted: 5 }],
      staleSeconds: 180,
    };
    render(<MyPicks data={{ ...data([pick()], [card({ state: "live" })]), live }} />);
    const before = rt.channels;
    await userEvent.click(screen.getByRole("button", { name: /Jayson Tatum/ }));
    const sheet = await screen.findByTestId("pick-sheet");
    expect(within(sheet).getByTestId("live-stats")).toHaveAccessibleName(/PHI 55, BOS 60, third quarter\. Jayson Tatum 18 of 25 points, 7 to go\./);
    expect(rt.channels).toBe(before + 1);
    expect(rt.filter).toMatchObject({ table: "player_live", filter: "game_id=in.(g1)" });
  });

  it("with the live_stats flag off the sheet's card has no stats side", async () => {
    render(<MyPicks data={data([pick()], [card({ state: "live" })])} />);
    await userEvent.click(screen.getByRole("button", { name: /Jayson Tatum/ }));
    const sheet = await screen.findByTestId("pick-sheet");
    expect(within(sheet).queryByTestId("live-stats")).toBeNull();
  });
});
