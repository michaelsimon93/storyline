"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { buildMyPicks, type MyPickCard, type MyPickItem } from "@/lib/my-picks";
import { useLivePrices, type MarketPatch } from "@/lib/live-prices";
import type { LoadedMyPicks } from "@/lib/load-my-picks";
import { formatMoney } from "@/lib/money";
import { PickRow } from "./PickRow";
import { StatTile } from "./StatTile";

// Why (STO-19, design.md §6): the server loads the rows and this screen decides each row's status with the same pure
// rule (lib/my-picks.ts), so it can re-decide as things change without a reload:
//   - Results: one Realtime channel on the markets behind the open picks (the deck's pattern, lib/live-prices.ts).
//     settle_market writes a market's result and pays its picks in one transaction, so when a result or status
//     arrives, router.refresh() brings back picks and a balance that already agree. No Won row before the money moves.
//   - Prices: a live row's "now N%" is patched in place from the same channel, with no refresh.
//   - Time: a 15s clock moves an upcoming row to live at its lock time.
// A new pick appears without a manual refresh because Picks is rendered on the server each time you open the tab.
const TICK_MS = 15_000;

function Section({ title, items }: { title: string; items: MyPickItem[] }) {
  if (items.length === 0) return null;
  const id = `picks-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="text-xs font-bold tracking-[0.12em] text-text-muted uppercase">{title}</h2>
      <ul className="overflow-hidden rounded-tile border border-border-subtle bg-surface-2 px-4 [&>li:last-child]:border-b-0">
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
            timeLabel={p.timeLabel}
            nowCents={p.nowCents}
            refunded={p.refunded}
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

  // A new load from the server holds the newest rows: drop the patches and restart the clock from its time.
  React.useEffect(() => {
    setPatches({});
    setNowMs(Date.now());
  }, [data]);

  React.useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => clearInterval(t);
  }, []);

  const cards = React.useMemo<MyPickCard[]>(
    () =>
      data.cards.map((c) => {
        const p = patches[c.market_id];
        return p ? { ...c, yes_ask_cents: p.yesCents, no_ask_cents: p.noCents } : c;
      }),
    [data.cards, patches],
  );
  const view = React.useMemo(() => buildMyPicks(data.picks, cards, data.players, data.teams, nowMs), [data, cards, nowMs]);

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
      // Canvas board "My picks, empty" (STO-196): same frame as the Stories empty states and Leaders coming soon. The
      // canvas's gold icon stays neutral (gold is reserved, design.md §2); the icon is the Stories tab's, since the
      // button goes there. The line drops the canvas's "Ten": the story count is config and can be zero before publish.
      <section className="flex min-h-[calc(100dvh-12rem)] flex-col items-center justify-center gap-5 px-4 text-center">
        <div aria-hidden="true" className="flex size-[88px] items-center justify-center rounded-card border border-border bg-surface-2 text-text-2">
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 5h16v11H8l-4 4V5z" />
          </svg>
        </div>
        <h2 className="text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text">No picks yet</h2>
        <p className="max-w-[290px] text-sm leading-normal text-balance text-text-3">Find a storyline you believe in and make the call.</p>
        <Link href="/" className={buttonVariants({ variant: "primary" })}>
          Open today&apos;s stories
        </Link>
      </section>
    );
  }

  // No plus or minus sign (design.md §4) and never color alone (§7): the word goes in the label ("Net won"), because
  // "Lost $0.91" doesn't fit a third of the column at the tile's 28px and wrapped onto two lines.
  const net = view.netCents;
  const netLabel = net > 0 ? "Net won" : net < 0 ? "Net lost" : "Net total";
  const netTone = net > 0 ? "win" : net < 0 ? "loss" : "default";

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Record" value={`${view.won}–${view.lost}`} className="px-3.5" />
        <StatTile label={netLabel} value={formatMoney(Math.abs(net))} tone={netTone} className="px-3.5" />
        <StatTile label="Open" value={String(view.open.length)} className="px-3.5" />
      </div>
      <Section title="Tonight" items={view.open} />
      <Section title="Settled" items={view.settled} />
    </div>
  );
}
