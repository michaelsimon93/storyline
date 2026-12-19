"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import type { GameLiveRow, PlayerLiveRow } from "@/lib/live-stats";

const PHASES = ["live", "break", "final"];

// Why a second channel next to deck-markets: the live rows change on their own clock (one write a minute per game while
// it's on) and only while the live_stats flag is on, so the price channel stays as it is when the flag is off.
// INSERT as well as UPDATE: a game's first row is an insert, and that's the moment the card gets its stats side.
// Rows missed while the socket was down are fetched again by the server (`onResync`), as prices are.
export function useLiveStatsFeed(
  gameIds: string[],
  enabled: boolean,
  { onGame, onPlayer, onResync }: { onGame: (row: GameLiveRow) => void; onPlayer: (row: PlayerLiveRow) => void; onResync: () => void },
) {
  const ids = enabled ? gameIds.join(",") : "";
  const handlers = React.useRef({ onGame, onPlayer, onResync });
  React.useEffect(() => {
    handlers.current = { onGame, onPlayer, onResync };
  });

  React.useEffect(() => {
    if (!ids) return;
    const db = createClient();
    let wasDown = false;
    const filter = `game_id=in.(${ids})`;
    const channel = db
      .channel("deck-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "game_live", filter }, (payload) => {
        const g = payload.new as GameLiveRow;
        // A delete has no new row, and a phase we don't know is dropped rather than shown; the next refresh sorts it out.
        if (!g || !g.game_id || !PHASES.includes(g.phase)) return;
        handlers.current.onGame(g);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "player_live", filter }, (payload) => {
        const p = payload.new as PlayerLiveRow;
        if (!p || !p.game_id || !p.player_id) return;
        handlers.current.onPlayer(p);
      })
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
