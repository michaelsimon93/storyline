import { describe, expect, it, vi } from "vitest";
import { createProfile } from "@/lib/profile";

const db = (...errors: ({ code?: string; message: string } | null)[]) => {
  const rpc = vi.fn();
  errors.forEach((error) => rpc.mockResolvedValueOnce({ error }));
  return { rpc };
};

describe("createProfile", () => {
  it("passes the name and referrer to create_profile", async () => {
    const d = db(null);
    expect(await createProfile(d, "Sam_2", "ref-id")).toEqual({ ok: true });
    expect(d.rpc).toHaveBeenCalledWith("create_profile", { p_display_name: "Sam_2", p_referrer: "ref-id" });
  });

  it("treats profile_exists as success: a double-tap must not show an error", async () => {
    expect(await createProfile(db({ message: "profile_exists" }), "Sam_2", null)).toEqual({ ok: true });
  });

  it("returns a specific status for each name rule", async () => {
    expect(await createProfile(db({ message: "display_name_taken" }), "Sam_2", null)).toEqual({ ok: false, status: "taken" });
    expect(await createProfile(db({ message: "display_name_reserved" }), "Admin", null)).toEqual({ ok: false, status: "reserved" });
  });

  it("retries without the referrer when it names nobody", async () => {
    const d = db({ code: "23503", message: "fk" }, null);
    expect(await createProfile(d, "Sam_2", "ghost")).toEqual({ ok: true });
    expect(d.rpc).toHaveBeenLastCalledWith("create_profile", { p_display_name: "Sam_2", p_referrer: null });
  });

  it("reports a missing session as 'session'", async () => {
    expect(await createProfile(db({ message: "not_authenticated" }), "Sam_2", null)).toEqual({ ok: false, status: "session" });
  });

  it("does not retry other failures, and reports them as a generic error", async () => {
    const d = db({ message: "boom" });
    expect(await createProfile(d, "Sam_2", "ref")).toEqual({ ok: false, status: "error" });
    expect(d.rpc).toHaveBeenCalledTimes(1);
  });
});
