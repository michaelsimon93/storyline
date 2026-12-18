import { createClient } from "@/lib/supabase/client";

// Why: the claim's rules (storyline day, sign-up day, once a day, modal shown on any device) live in Postgres
// (claim_status / claim_daily, STO-22). This file only carries their answers to the UI, so the app does no time math.
export interface ClaimStatus {
  claimable: boolean;
  /** The spin wheel's amounts (STO-247): the server picks one when the claim is collected. */
  wheelCents: number[];
  /** The once-a-day modal already opened today, on any device. */
  modalShownToday: boolean;
}

export type CollectResult =
  | { kind: "collected"; amountCents: number; balanceCents: number }
  /** Already collected today (another tab or device), or not open yet: either way there is nothing to collect now. */
  | { kind: "gone" }
  | { kind: "failed"; reason: "network" | "session" | "other" };

export function mapClaimError(message: string): CollectResult {
  switch (message) {
    case "already_claimed":
    case "claim_signup_day":
      return { kind: "gone" };
    case "not_authenticated":
      return { kind: "failed", reason: "session" };
    default:
      return { kind: "failed", reason: "other" };
  }
}

/** Spin → claim_daily(). One transaction on the server picks the amount, pays it and logs grant_claimed. */
export async function collectClaim(): Promise<CollectResult> {
  try {
    const { data, error } = await createClient().rpc("claim_daily");
    if (error) return mapClaimError(error.message ?? "");
    const row = (Array.isArray(data) ? data[0] : data) as { amount_cents: number; balance_cents: number } | null;
    if (!row) return { kind: "failed", reason: "other" };
    return { kind: "collected", amountCents: row.amount_cents, balanceCents: row.balance_cents };
  } catch {
    return { kind: "failed", reason: "network" };
  }
}

/** Logs the modal's showing or dismissal. Best effort: a lost event only means the modal may show once more today. */
export function logClaimModal(event: "claim_modal_shown" | "claim_modal_dismissed"): void {
  try {
    void createClient().rpc("log_claim_modal", { p_event: event }).then(() => {}, () => {});
  } catch {
    // ignore
  }
}
