"use client";

import { Analytics as VercelAnalytics } from "@vercel/analytics/next";
import { stripQuery } from "@/lib/analytics";

// Client wrapper: `beforeSend` is a function, so it can't be passed from the server-rendered root layout.
export function Analytics() {
  return <VercelAnalytics beforeSend={stripQuery} />;
}
