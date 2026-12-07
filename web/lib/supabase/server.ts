import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseEnv } from "./env";

// Why: server components and actions read the session from cookies (ADR-016's RLS needs the user's JWT, so
// we never use a service key here). Server components can't write cookies; the proxy already refreshed the
// session for this request, so a failed write there is safe to ignore.
export async function createClient() {
  const store = await cookies();
  const { url, anonKey } = supabaseEnv();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* called from a server component: the proxy owns session refresh */
        }
      },
    },
  });
}
