import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetFlagExposures, logFlagExposure } from "@/lib/flag-exposure";

const db = vi.hoisted(() => ({ insert: vi.fn(), session: { user: { id: "u1" } } as null | { user: { id: string } } }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getSession: async () => ({ data: { session: db.session } }) },
    from: (t: string) => ({ insert: (row: unknown) => { db.insert(t, row); return Promise.resolve({ error: null }); } }),
  }),
}));

beforeEach(() => { forgetFlagExposures(); db.insert.mockReset(); db.session = { user: { id: "u1" } }; });

describe("logFlagExposure (ADR-018)", () => {
  it("writes one flag_exposure row for the signed-in user, once per page", async () => {
    await logFlagExposure("live_stats", true);
    await logFlagExposure("live_stats", true);
    expect(db.insert).toHaveBeenCalledTimes(1);
    expect(db.insert).toHaveBeenCalledWith("events", { user_id: "u1", event: "flag_exposure", props: { flag: "live_stats", enabled: true } });
  });

  it("writes nothing without a session, and still logs once the session is there", async () => {
    db.session = null;
    await logFlagExposure("live_stats", true);
    expect(db.insert).not.toHaveBeenCalled();
    db.session = { user: { id: "u1" } };
    await logFlagExposure("live_stats", true);
    expect(db.insert).toHaveBeenCalledTimes(1);
  });
});
