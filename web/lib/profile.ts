import { statusFromError } from "@/lib/display-name";
import type { NameStatus } from "@/components/storyline/NameField";

export type Profile = { displayName: string; balanceCents: number; createdAt: string };
export type NameResult = { ok: true } | { ok: false; status: Exclude<NameStatus, "valid"> | "error" | "session" };

// Hand-typed on purpose: generated database types are STO-150.
type Rpc = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ error: { code?: string; message: string } | null }> };

/**
 * Creates the profile (and the one $100 signup grant, inside create_profile). Why "profile_exists" is success:
 * a double-tap or a retry hits it, and that user already has their name and their $100.
 * Why the retry without a referrer: a ?ref= that names nobody must never block signup.
 */
export async function createProfile(db: Rpc, name: string, referrer: string | null): Promise<NameResult> {
  let { error } = await db.rpc("create_profile", { p_display_name: name, p_referrer: referrer });
  if (error && referrer && error.code === "23503") {
    ({ error } = await db.rpc("create_profile", { p_display_name: name, p_referrer: null }));
  }
  if (!error || error.message.includes("profile_exists")) return { ok: true };
  if (error.message.includes("not_authenticated")) return { ok: false, status: "session" };
  return { ok: false, status: statusFromError(error.message) ?? "error" };
}
