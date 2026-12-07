import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "./env";

// Why: the browser needs its own client for Realtime (server components can't hold a socket). It uses the same
// anon key and the user's session cookie, so RLS applies exactly as on the server (ADR-016); never a service key.
export function createClient() {
  const { url, anonKey } = supabaseEnv();
  return createBrowserClient(url, anonKey);
}
