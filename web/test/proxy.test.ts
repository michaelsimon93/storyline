import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = { getUser: vi.fn(), signInAnonymously: vi.fn() };
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth }) }));

import { REF_COOKIE, updateSession } from "@/lib/supabase/proxy";

const REF = "123e4567-e89b-12d3-a456-426614174000";
const req = (path: string) => new NextRequest(`http://localhost${path}`);

beforeEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost:54321";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  auth.getUser.mockReset();
  auth.signInAnonymously.mockReset();
});

describe("updateSession", () => {
  it("signs in anonymously when there is no user", async () => {
    auth.getUser.mockResolvedValue({ data: { user: null } });
    await updateSession(req("/"));
    expect(auth.signInAnonymously).toHaveBeenCalledTimes(1);
  });

  it("does not create a second user for a returning visitor", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    await updateSession(req("/"));
    expect(auth.signInAnonymously).not.toHaveBeenCalled();
  });

  it("keeps a valid ?ref= in an httpOnly cookie", async () => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    const res = await updateSession(req(`/?ref=${REF.toUpperCase()}`));
    expect(res.cookies.get(REF_COOKIE)).toMatchObject({ value: REF, httpOnly: true });
  });

  it.each(["nope", "1; drop table profiles", ""])("ignores a bad ?ref= (%j)", async (ref) => {
    auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    const res = await updateSession(req(`/?ref=${encodeURIComponent(ref)}`));
    expect(res.cookies.get(REF_COOKIE)).toBeUndefined();
  });
});
