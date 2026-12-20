"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";

// Why: the spec's events list and ADR-018 ask for a `flag_exposure` event whenever a flag changes what a user sees, so a flag's
// effect can be measured. Once per page load per flag is enough for that, and keeps a 60s Realtime poll from
// writing an event a minute. Best effort: a lost event never blocks the screen. events allows a signed-in user to
// insert their own rows only (insert_own_events), so the user id comes from the local session.
const logged = new Set<string>();

export async function logFlagExposure(flag: string, enabled: boolean): Promise<void> {
  const key = `${flag}:${enabled}`;
  if (logged.has(key)) return;
  try {
    const db = createClient();
    const { data } = await db.auth.getSession();
    const userId = data.session?.user.id;
    // No session yet: leave it unmarked, so the next render can log it once the session is there.
    if (!userId || logged.has(key)) return;
    logged.add(key);
    await db.from("events").insert({ user_id: userId, event: "flag_exposure", props: { flag, enabled } });
  } catch {
    // ignore: analytics only
  }
}

/** Logs `flag_exposure` the first time `shown` turns true on this page. */
export function useFlagExposure(flag: string, shown: boolean) {
  React.useEffect(() => {
    if (shown) void logFlagExposure(flag, true);
  }, [flag, shown]);
}

/** Test hook. */
export function forgetFlagExposures() {
  logged.clear();
}
