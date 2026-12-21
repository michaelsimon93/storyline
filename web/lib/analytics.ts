import type { BeforeSendEvent } from "@vercel/analytics/next";

// Why (STO-179): page URLs go to Vercel Analytics as-is, and `/?ref=<uuid>` share links carry another user's ID.
// Drop the whole query string (and hash) rather than just `ref`, so a param added later can't leak by default.
export function stripQuery(event: BeforeSendEvent): BeforeSendEvent {
  const url = new URL(event.url);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}
