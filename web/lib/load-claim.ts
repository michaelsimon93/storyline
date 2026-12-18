import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { ClaimStatus } from "@/lib/claim";

/** Today's claim for the signed-in user, or null (no profile, or the read failed: the app then shows no claim at all). */
export const loadClaimStatus = cache(async (): Promise<ClaimStatus | null> => {
  try {
    const { data, error } = await (await createClient()).rpc("claim_status");
    const row = Array.isArray(data) ? data[0] : null;
    if (error || !row) return null;
    return { claimable: !!row.claimable, wheelCents: Array.isArray(row.wheel_cents) ? row.wheel_cents.map(Number) : [], modalShownToday: !!row.modal_shown_today };
  } catch {
    return null;
  }
});
