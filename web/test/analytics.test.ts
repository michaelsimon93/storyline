import { describe, expect, it } from "vitest";
import { stripQuery } from "@/lib/analytics";

describe("stripQuery", () => {
  it("drops a share link's ref so no user ID reaches analytics", () => {
    const out = stripQuery({ type: "pageview", url: "https://storyline.app/?ref=123e4567-e89b-12d3-a456-426614174000" });
    expect(out.url).toBe("https://storyline.app/");
  });

  it("drops every query param and the hash, keeping the path", () => {
    const out = stripQuery({ type: "pageview", url: "https://storyline.app/picks?ref=x&utm_source=y#top" });
    expect(out.url).toBe("https://storyline.app/picks");
  });
});
