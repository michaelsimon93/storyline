import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

// Pages only: not static files, the manifest, or the dev catalog (which needs no user).
export const config = {
  matcher: ["/((?!_next/|dev(?:/|$)|manifest\\.webmanifest|apple-icon|favicon|.*\\.(?:png|jpg|svg|ico|webp)$).*)"],
};
