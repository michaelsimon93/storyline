import { createClient } from "@/lib/supabase/server";

/** The storyline day from the database (the one place that rule lives). A failure hides the date line instead of breaking every screen. */
export async function loadStorylineDay(): Promise<string | null> {
  try {
    const { data, error } = await (await createClient()).rpc("storyline_today");
    return error || typeof data !== "string" ? null : data;
  } catch {
    return null;
  }
}
