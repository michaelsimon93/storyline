import { createClient } from "@/lib/supabase/server";

export type PickRecord = { won: number; lost: number };

/** The player's settled won–lost record, counted the same way as My Picks' Record tile (void picks don't count). */
// Why two head counts: the sheet needs only the numbers, so no pick rows cross the wire. RLS (read_own_picks) scopes
// both to the signed-in user. A failure hides the tile instead of breaking every screen, like the date line.
export async function loadRecord(): Promise<PickRecord | null> {
  try {
    const db = await createClient();
    const count = (status: "won" | "lost") => db.from("picks").select("status", { count: "exact", head: true }).eq("status", status);
    const [won, lost] = await Promise.all([count("won"), count("lost")]);
    if (won.error || lost.error || won.count == null || lost.count == null) return null;
    return { won: won.count, lost: lost.count };
  } catch {
    return null;
  }
}
