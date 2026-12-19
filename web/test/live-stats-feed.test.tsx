import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useLiveStatsFeed } from "@/lib/live-stats-feed";

type Cb = (p: { new: Record<string, unknown> }) => void;
const rt = vi.hoisted(() => ({ subs: [] as { table: string; filter: string; event: string; cb: Cb }[], channels: 0, removed: 0, status: null as null | ((s: string) => void) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const channel = {
      on(_t: string, f: { table: string; filter: string; event: string }, cb: Cb) { rt.subs.push({ ...f, cb }); return channel; },
      subscribe(cb: (s: string) => void) { rt.status = cb; return channel; },
    };
    return { channel: () => { rt.channels++; return channel; }, removeChannel: () => { rt.removed++; return Promise.resolve("ok"); } };
  },
}));

const handlers = () => ({ onGame: vi.fn(), onPlayer: vi.fn(), onResync: vi.fn() });

beforeEach(() => { rt.subs = []; rt.channels = 0; rt.removed = 0; rt.status = null; });

describe("useLiveStatsFeed", () => {
  it("opens one channel for both tables, inserts included, filtered to the deck's games", () => {
    const { unmount } = renderHook(() => useLiveStatsFeed(["g1", "g2"], true, handlers()));
    expect(rt.channels).toBe(1);
    expect(rt.subs.map((s) => [s.table, s.event, s.filter])).toEqual([
      ["game_live", "*", "game_id=in.(g1,g2)"],
      ["player_live", "*", "game_id=in.(g1,g2)"],
    ]);
    unmount();
    expect(rt.removed).toBe(1);
  });

  it("opens nothing with the flag off or no games", () => {
    renderHook(() => useLiveStatsFeed(["g1"], false, handlers()));
    renderHook(() => useLiveStatsFeed([], true, handlers()));
    expect(rt.channels).toBe(0);
  });

  it("passes rows on, drops a phase it doesn't know and a delete's empty row", () => {
    const h = handlers();
    renderHook(() => useLiveStatsFeed(["g1"], true, h));
    const [games, players] = rt.subs;
    games.cb({ new: { game_id: "g1", phase: "live", home_score: 2 } });
    games.cb({ new: { game_id: "g1", phase: "halftime" } });
    games.cb({ new: {} });
    players.cb({ new: { game_id: "g1", player_id: "p1", points: 4 } });
    players.cb({ new: {} });
    expect(h.onGame).toHaveBeenCalledTimes(1);
    expect(h.onPlayer).toHaveBeenCalledTimes(1);
  });

  it("asks the server again after the socket comes back, not on the first connect", () => {
    const h = handlers();
    renderHook(() => useLiveStatsFeed(["g1"], true, h));
    rt.status!("SUBSCRIBED");
    expect(h.onResync).not.toHaveBeenCalled();
    rt.status!("CHANNEL_ERROR");
    rt.status!("SUBSCRIBED");
    expect(h.onResync).toHaveBeenCalledTimes(1);
  });
});
