import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/profile";

/** The signed-in user's profile and main balance, or null when they haven't picked a name yet. */
// Why cache(): the layout and the page both ask, and one request should hit the database once (STO-161).
// Why getClaims() (STO-216): the proxy already asked the auth server about this session with getUser() on this
// request, so here we only need the user id. getClaims() checks the token's signature locally when the project uses
// asymmetric signing keys, and falls back to the same auth-server call when it doesn't. RLS still checks the token
// on every query. Profile and wallet are read together: the wallet read is scoped by RLS, so it doesn't wait on the id.
export const loadProfile = cache(async (): Promise<Profile | null> => {
  const db = await createClient();
  const { data: auth } = await db.auth.getClaims();
  const userId = auth?.claims.sub;
  if (!userId) return null;
  const [{ data: profile }, { data: wallet }] = await Promise.all([
    db.from("profiles").select("display_name, created_at").eq("user_id", userId).maybeSingle(),
    db.from("wallet_balances").select("balance_cents").eq("kind", "main").maybeSingle(),
  ]);
  if (!profile) return null;
  return {
    displayName: profile.display_name as string,
    balanceCents: (wallet?.balance_cents as number | undefined) ?? 0,
    createdAt: profile.created_at as string,
  };
});
