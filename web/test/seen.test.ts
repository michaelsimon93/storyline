import { describe, expect, it } from "vitest";
import { loadSeen, saveSeen } from "@/lib/seen";

function fakeStorage(initial: Record<string, string> = {}) {
  const m = new Map(Object.entries(initial));
  return {
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}

describe("seen cards, per storyline day", () => {
  it("keeps the set across a reload on the same day", () => {
    const s = fakeStorage();
    saveSeen("2026-12-07", new Set(["a", "b"]), s);
    expect([...loadSeen("2026-12-07", s)].sort()).toEqual(["a", "b"]);
  });

  it("starts empty on the next day and drops the old day's key", () => {
    const s = fakeStorage();
    saveSeen("2026-12-07", new Set(["a"]), s);
    expect(loadSeen("2026-12-08", s).size).toBe(0);
    expect(s.keys()).toEqual([]);
  });

  it("a card marked before the first read never shrinks the saved set", () => {
    const s = fakeStorage();
    saveSeen("d", new Set(["a", "b"]), s);
    saveSeen("d", new Set(["c"]), s); // what the first card's mark does on a reload
    expect([...loadSeen("d", s)].sort()).toEqual(["a", "b", "c"]);
  });

  it("survives corrupt or blocked storage", () => {
    expect(loadSeen("d", fakeStorage({ "storyline:seen:d": "{nope" })).size).toBe(0);
    expect(loadSeen("d", fakeStorage({ "storyline:seen:d": '{"a":1}' })).size).toBe(0);
    expect(() => saveSeen("d", new Set(["a"]), { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } })).not.toThrow();
  });
});
