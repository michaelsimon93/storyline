"use client";

import * as React from "react";

// Why: "seen" is per device, kept in localStorage (STO-16, decided Dec 7), and "done" means seen all 10, not
// picked all 10. The key carries the storyline day the cards belong to, so the next day's cards start unseen
// and the old day's key is dropped. (Keyed by slate day, not calendar midnight: between 00:00 and 03:00 ET the
// slate is still yesterday's, and resetting then would show seen cards as unseen.)
const PREFIX = "storyline:seen:";

export function loadSeen(day: string, storage: Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">): Set<string> {
  try {
    for (let i = storage.length - 1; i >= 0; i--) {
      const k = storage.key(i);
      if (k?.startsWith(PREFIX) && k !== PREFIX + day) storage.removeItem(k);
    }
    const parsed: unknown = JSON.parse(storage.getItem(PREFIX + day) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set(); // storage blocked or corrupt: nothing is seen, nothing breaks
  }
}

// Why: merges with what's already stored, so a card marked seen before the first read finishes (effects run
// child-first) can never shrink the saved set.
export function saveSeen(day: string, seen: ReadonlySet<string>, storage: Pick<Storage, "getItem" | "setItem">): void {
  try {
    const stored: unknown = JSON.parse(storage.getItem(PREFIX + day) ?? "[]");
    const union = new Set([...(Array.isArray(stored) ? stored : []), ...seen]);
    storage.setItem(PREFIX + day, JSON.stringify([...union]));
  } catch {
    /* private mode or full: seen just won't survive a reload */
  }
}

/** The seen set for today's cards. Starts empty on the server and first render, then reads storage, so SSR and hydration match. */
export function useSeen(day: string): { seen: ReadonlySet<string>; markSeen: (id: string) => void } {
  const [seen, setSeen] = React.useState<ReadonlySet<string>>(new Set());
  React.useEffect(() => {
    const stored = loadSeen(day, window.localStorage);
    setSeen((prev) => new Set([...stored, ...prev]));
  }, [day]);
  const markSeen = React.useCallback(
    (id: string) => setSeen((prev) => (prev.has(id) ? prev : new Set(prev).add(id))),
    [],
  );
  // The write is an effect, not part of the state update, so it stays pure under Strict Mode.
  React.useEffect(() => {
    if (seen.size) saveSeen(day, seen, window.localStorage);
  }, [day, seen]);
  return { seen, markSeen };
}
