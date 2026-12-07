import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/profile";

/** The signed-in user's profile and main balance, or null when they haven't picked a name yet. */
// Why cache(): the layout and the page both ask, and one request should hit the database once (STO-161).
export const loadProfile = cache(async (): Promise<Profile | null> => {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;
  const { data: profile } = await db.from("profiles").select("display_name, created_at").eq("user_id", auth.user.id).maybeSingle();
  if (!profile) return null;
  const { data: wallet } = await db.from("wallet_balances").select("balance_cents").eq("kind", "main").maybeSingle();
  return {
    displayName: profile.display_name as string,
    balanceCents: (wallet?.balance_cents as number | undefined) ?? 0,
    createdAt: profile.created_at as string,
  };
});
