import { CATEGORIES, LEADERBOARD_COLUMNS, type Boards, type Category, type LeaderRow } from "@/lib/leaderboard";
import { createClient } from "@/lib/supabase/server";

// Why an RPC and not a table read: picks stay private, so each board comes from leaderboard(category), a definer
// function that hands back only rank, name and the number (STO-236, STO-267). All three boards load together, in
// parallel, when the tab opens: they're a few KB, and switching Return/Wins/Volume is then instant with no client
// fetch path. Read fresh each time, like My Picks. A database error throws instead of showing "No leaders yet".
export async function loadLeaderboards(): Promise<Boards> {
  const db = await createClient();
  const load = async (category: Category): Promise<LeaderRow[]> => {
    const { data, error } = await db.rpc("leaderboard", { p_category: category }).select(LEADERBOARD_COLUMNS);
    if (error) throw new Error(`leaderboard(${category}): ${error.message}`);
    return (data ?? []) as LeaderRow[];
  };
  const [ret, wins, volume] = await Promise.all(CATEGORIES.map((c) => load(c.id)));
  return { return: ret, wins, volume };
}
