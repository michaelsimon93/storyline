// Why: the only place that reads the Supabase env vars, so a missing one fails loudly with its name
// instead of as a vague auth error later. Supabase access lives in lib/supabase/ so swapping it touches one folder.
export function supabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set (see web/.env.example)");
  if (!anonKey) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set (see web/.env.example)");
  return { url, anonKey };
}
