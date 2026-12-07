"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";

export interface MarketPatch {
  yesCents: number | null;
  noCents: number | null;
  pricesUpdatedAt: string | null;
  marketStatus: "open" | "paused" | "closed" | "settled";
  result: "yes" | "no" | "scalar" | null;
}

const STATUSES = ["open", "paused", "closed", "settled"];
const RESULTS = ["yes", "no", "scalar"];

interface MarketRow {
  id: string;
  yes_ask_cents: number | null;
  no_ask_cents: number | null;
  prices_updated_at: string | null;
  status: string;
  result: string | null;
}

// Why one deck-wide channel (Michael's call, Dec 7): one socket for all of today's markets instead of one per card,
// so swiping never opens or closes a subscription. postgres_changes on `markets` (in the supabase_realtime publication,
// readable by signed-in users) carries the price, its timestamp, the status and the result in one row.
// Prices that arrive while the socket is down are lost, so when it comes back we ask the server for fresh rows
// (`onResync`). Until then, nothing is faked: a price that stops updating for 15 minutes goes disabled with "Last updated" on its own.
export function useLivePrices(
  marketIds: string[],
  { onResync, onChange }: { onResync: () => void; onChange: (marketId: string, patch: MarketPatch) => void },
) {
  const ids = marketIds.join(",");
  // The latest callbacks, without re-subscribing every time the parent re-renders.
  const handlers = React.useRef({ onResync, onChange });
  React.useEffect(() => {
    handlers.current = { onResync, onChange };
  });

  React.useEffect(() => {
    if (!ids) return;
    const db = createClient();
    let wasDown = false;
    const channel = db
      .channel("deck-markets")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "markets", filter: `id=in.(${ids})` },
        (payload) => {
          const m = payload.new as MarketRow;
          // Realtime sends plain strings. A value we don't know is dropped, never shown as a state; the next refresh sorts it out.
          if (!STATUSES.includes(m.status) || (m.result !== null && !RESULTS.includes(m.result))) return;
          handlers.current.onChange(m.id, {
            yesCents: m.yes_ask_cents,
            noCents: m.no_ask_cents,
            pricesUpdatedAt: m.prices_updated_at,
            marketStatus: m.status as MarketPatch["marketStatus"],
            result: m.result as MarketPatch["result"],
          });
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          if (wasDown) handlers.current.onResync();
          wasDown = false;
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          wasDown = true;
        }
      });
    return () => {
      void db.removeChannel(channel);
    };
  }, [ids]);
}
