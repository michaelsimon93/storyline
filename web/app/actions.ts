"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { statusFromError } from "@/lib/display-name";
import { createProfile, type NameResult } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { REF_COOKIE } from "@/lib/supabase/proxy";

// Why: both writes run on the server with the user's own session, so RLS and the name trigger decide
// everything; nothing here can do more than the user could.
export async function createProfileAction(name: string): Promise<NameResult> {
  const store = await cookies();
  const result = await createProfile(await createClient(), name.trim(), store.get(REF_COOKIE)?.value ?? null);
  if (result.ok) {
    store.delete(REF_COOKIE);
    revalidatePath("/", "layout");
  }
  return result;
}

export async function renameAction(name: string): Promise<NameResult> {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return { ok: false, status: "session" };
  const { error } = await db.from("profiles").update({ display_name: name.trim() }).eq("user_id", auth.user.id);
  if (error) return { ok: false, status: statusFromError(error.message) ?? "error" };
  revalidatePath("/", "layout");
  return { ok: true };
}
