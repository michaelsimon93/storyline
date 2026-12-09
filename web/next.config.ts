import type { NextConfig } from "next";

const config: NextConfig = {
  experimental: {
    // Why (STO-216): keep a visited tab in the browser's router cache for 30s, so going back to it is instant instead
    // of a fresh server render. Picks stay current: placing a pick calls router.refresh(), which clears this cache,
    // and settlement arrives over Realtime on the open screen. 30s caps how stale a revisited tab can be otherwise.
    staleTimes: { dynamic: 30 },
  },
};

export default config;
