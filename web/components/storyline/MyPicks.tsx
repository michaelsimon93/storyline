"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { buildDeck, type FeedRow } from "@/lib/deck";
import { buildMyPicks, type MyPickItem } from "@/lib/my-picks";
import { pickSheetView } from "@/lib/pick-sheet";
import { useLivePrices, type MarketPatch } from "@/lib/live-prices";
import { useLiveStatsFeed } from "@/lib/live-stats-feed";
import { useFlagExposure } from "@/lib/flag-exposure";
import type { GameLiveRow, PlayerLiveRow } from "@/lib/live-stats";
import { TAB_ICONS } from "@/lib/tabs";
import type { LoadedMyPicks } from "@/lib/load-my-picks";
import { PickRow } from "./PickRow";
import { PickSheet } from "./PickSheet";
import { hasStatsSide } from "./StoryCard";
import { cardProps } from "./StoryDeck";
import { MessageIcon, MessageScreen } from "./MessageScreen";
import { PicksStats } from "./PicksStats";

// Why (STO-19, design.md §6): the server loads the rows and this screen decides each row's status with the same pure
// rule (lib/my-picks.ts), so it can re-decide as things change without a reload:
//   - Results: one Realtime channel on the markets behind the open picks (the deck's pattern, lib/live-prices.ts).
//     settle_market writes a market's result and pays its picks in one transaction, so when a result or status
//     arrives, router.refresh() brings back picks and a balance that already agree. No Won row before the money moves.
//   - Prices: a live row's "now N%" is patched in place from the same channel, with no refresh.
//   - Time: a 15s clock moves an upcoming row to live at its lock time.
// A new pick appears without a manual refresh because Picks is rendered on the server each time you open the tab.
const TICK_MS = 15_000;

function Section({ title, items, onSelect }: { title: string; items: MyPickItem[]; onSelect: (id: string) => void }) {
  if (items.length === 0) return null;
  const id = `picks-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-xs font-bold tracking-[0.12em] text-text-muted uppercase">{title}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((p) => (
          <PickRow
            key={p.id}
            kind={p.kind}
            playerName={p.playerName}
            lineLabel={p.lineLabel}
            side={p.side}
            priceCents={p.priceCents}
            stakeCents={p.stakeCents}
            teamColor={p.teamColor}
            secondaryColor={p.secondaryColor}
            headshotUrl={p.headshotUrl}
            timeLabel={p.timeLabel}
            nowCents={p.nowCents}
            refunded={p.refunded}
            onSelect={() => onSelect(p.id)}
          />
        ))}
      </ul>
    </section>
  );
}

export function MyPicks({ data }: { data: LoadedMyPicks }) {
  const router = useRouter();
  const [nowMs, setNowMs] = React.useState(data.loadedAt);
  const [patches, setPatches] = React.useState<Record<string, MarketPatch>>({});
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = React.useState(false);
  // Live stat rows from Realtime for the open sheet's game (v1.1), until the next server load.
  const [liveGames, setLiveGames] = React.useState<Record<string, GameLiveRow>>({});
  const [livePlayers, setLivePlayers] = React.useState<Record<string, PlayerLiveRow>>({});

  // A new load from the server holds the newest rows: drop the patches and restart the clock from its time.
  React.useEffect(() => {
    setPatches({});
    setLiveGames({});
    setLivePlayers({});
    setNowMs(Date.now());
  }, [data]);

  React.useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(t);
  }, []);

  const cards = React.useMemo<FeedRow[]>(
    () =>
      data.cards.map((c) => {
        const p = patches[c.market_id];
        return p ? { ...c, yes_ask_cents: p.yesCents, no_ask_cents: p.noCents, prices_updated_at: p.pricesUpdatedAt } : c;
      }),
    [data.cards, patches],
  );
  const view = React.useMemo(() => buildMyPicks(data.picks, cards, data.players, data.teams, nowMs), [data, cards, nowMs]);

  // The sheet (STO-251): the selected pick's card, built by Stories' own buildDeck so its state and story match Stories.
  // The selection is kept through a close so the sheet's slide-down still has content to show.
  const sheet = React.useMemo(() => {
    const row = selectedId ? data.picks.find((p) => p.id === selectedId) : undefined;
    const item = row && [...view.open, ...view.settled].find((p) => p.id === row.id);
    const feed = row && cards.find((c) => c.id === row.card_id);
    if (!row || !item || !feed) return null;
    // The server's live rows with any newer ones from Realtime laid over them, by game and by game:player.
    const live = data.live && {
      ...data.live,
      games: Object.values({ ...Object.fromEntries(data.live.games.map((g) => [g.game_id, g])), ...liveGames }),
      players: Object.values({ ...Object.fromEntries(data.live.players.map((p) => [`${p.game_id}:${p.player_id}`, p])), ...livePlayers }),
    };
    const [deckCard] = buildDeck([feed], data.players, data.teams, data.games, {
      nowMs,
      maxPriceAgeSeconds: data.maxPriceAgeSeconds,
      picks: data.picks.filter((p) => p.card_id === row.card_id),
      live,
    });
    if (!deckCard) return null;
    return {
      card: cardProps(deckCard, { stakeCents: row.stake_cents, balanceCents: 0 }, {}),
      view: pickSheetView(row, item.kind, deckCard),
    };
  }, [selectedId, data, cards, view, nowMs, liveGames, livePlayers]);
  useFlagExposure("live_stats", sheetOpen && !!sheet && sheet.card.state !== "loading" && hasStatsSide(sheet.card.state, sheet.card.live));

  // Only the open sheet's game streams: the list itself shows no live stats until the cells are built.
  const sheetGame = sheetOpen && selectedId ? cards.find((c) => c.id === data.picks.find((p) => p.id === selectedId)?.card_id)?.game_id : undefined;
  useLiveStatsFeed(React.useMemo(() => (sheetGame ? [sheetGame] : []), [sheetGame]), !!data.live, {
    onGame: (g) => setLiveGames((prev) => ({ ...prev, [g.game_id]: g })),
    onPlayer: (p) => setLivePlayers((prev) => ({ ...prev, [`${p.game_id}:${p.player_id}`]: p })),
    onResync: () => router.refresh(),
  });
  const select = React.useCallback((id: string) => {
    setSelectedId(id);
    setSheetOpen(true);
  }, []);

  // Only open picks can still change; a settled pick never does.
  const openMarkets = React.useMemo(() => [...new Set(view.open.map((p) => p.marketId))].sort(), [view.open]);
  const cardByMarket = React.useMemo(() => new Map(data.cards.map((c) => [c.market_id, c])), [data.cards]);
  // What each market looked like last, so a price tick doesn't reload and a change reloads once. Reset by a new load.
  const last = React.useRef<Record<string, Pick<MarketPatch, "marketStatus" | "result">>>({});
  React.useEffect(() => {
    last.current = {};
  }, [data]);

  useLivePrices(openMarkets, {
    onChange: (marketId, patch) => {
      setPatches((prev) => ({ ...prev, [marketId]: patch }));
      const card = cardByMarket.get(marketId);
      const before = last.current[marketId] ?? (card ? { marketStatus: card.market_status, result: card.result } : null);
      last.current[marketId] = { marketStatus: patch.marketStatus, result: patch.result };
      if (before && (before.result !== patch.result || before.marketStatus !== patch.marketStatus)) router.refresh();
    },
    onResync: () => router.refresh(),
  });

  if (data.picks.length === 0) {
    return (
      // Canvas board "My picks, empty" (STO-196): the shared frame (MessageScreen), so the tile sits where it does on
      // Stories and Leaders. The canvas's gold icon stays neutral (gold is reserved, design.md §2); the icon is the
      // Picks tab's receipt, so the screen and its tab match (STO-226). The line drops the canvas's "Ten": the story
      // count is config and can be zero before publish.
      <MessageScreen
        icon={
          <MessageIcon>
            {TAB_ICONS["/picks"].map((d) => (
              <path key={d} d={d} />
            ))}
          </MessageIcon>
        }
        headline="No picks yet"
        line="Find a storyline you believe in and make the call."
        action={
          <Link href="/" className={buttonVariants({ variant: "primary" })}>
            Open today&apos;s stories
          </Link>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-6 pt-4">
      <PicksStats won={view.won} lost={view.lost} returnCents={view.netCents} volumeCents={view.volumeCents} />
      <Section title="Tonight" items={view.open} onSelect={select} />
      <Section title="Settled" items={view.settled} onSelect={select} />
      <PickSheet open={sheetOpen} onOpenChange={setSheetOpen} card={sheet?.card ?? null} view={sheet?.view ?? null} />
    </div>
  );
}
