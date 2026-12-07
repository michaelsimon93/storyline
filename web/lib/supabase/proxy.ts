import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "./env";

export const REF_COOKIE = "sl_ref";
const REF_MAX_AGE_SECONDS = 60 * 60 * 24;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Why (STO-35): runs before every page so the server knows who the user is on the very first render
// (gate or cards, no flash). It (1) refreshes the session cookie, (2) silently signs in anonymously when
// there is none, and (3) parks a valid ?ref= in a short-lived cookie until the user submits a name. Cookies
// are set on the request too, so server components in this same request see the new session.
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const { url, anonKey } = supabaseEnv();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // getUser() asks the auth server, so a revoked or forged cookie doesn't count as signed in.
  // Only sign in when the server says there is no valid session. A network or server error says nothing about the
  // cookie, and signing in then would replace a real user (and their picks) with a new empty one.
  // Known gap: crawlers with no cookie also get an anonymous user (bot handling is a separate issue, see the PR).
  const { data, error } = await supabase.auth.getUser();
  const unreachable = error?.name === "AuthRetryableFetchError" || (error?.status ?? 0) >= 500;
  if (!data.user && !unreachable) await supabase.auth.signInAnonymously();

  const ref = request.nextUrl.searchParams.get("ref");
  if (ref && UUID.test(ref)) {
    response.cookies.set(REF_COOKIE, ref.toLowerCase(), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: REF_MAX_AGE_SECONDS,
    });
  }
  return response;
}
