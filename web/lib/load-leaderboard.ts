import { LEADERBOARD_COLUMNS, type LeaderRow } from "@/lib/leaderboard";
import { createClient } from "@/lib/supabase/server";

// Why an RPC and not a table read: picks stay private, so the board comes from leaderboard_return(), a definer
// function that hands back only rank, name and Return (STO-236). It's read fresh each time the tab opens, like My Picks,
// so a pick that just settled moves you. A database error throws instead of showing "No leaders yet".
export async function loadLeaderboard(): Promise<LeaderRow[]> {
  const db = await createClient();
  const { data, error } = await db.rpc("leaderboard_return").select(LEADERBOARD_COLUMNS);
  if (error) throw new Error(`leaderboard_return: ${error.message}`);
  return (data ?? []) as LeaderRow[];
}
