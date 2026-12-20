"use client";

import * as React from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useRouter } from "next/navigation";
import { useBalance } from "@/components/BalanceProvider";
import { useClaim } from "@/components/ClaimProvider";
import { cardView, liveFor, withLiveRows, type CardFacts, type DeckCard, type Funds } from "@/lib/deck";
import type { GameLiveRow, PlayerLiveRow } from "@/lib/live-stats";
import { useLiveStatsFeed } from "@/lib/live-stats-feed";
import { useFlagExposure } from "@/lib/flag-exposure";
import { formatMoney, payoutCents } from "@/lib/money";
import { placePick } from "@/lib/place-pick";
import type { Side } from "./PickButtons";
import { useLivePrices, type MarketPatch } from "@/lib/live-prices";
import type { LoadedDeck } from "@/lib/load-deck";
import { useSeen } from "@/lib/seen";
import { cn } from "@/lib/utils";
import { EndCard, MAX_SHORTCUTS } from "./EndCard";
import { StoryCard, hasStatsSide, type StoryCardProps } from "./StoryCard";
import { StoryTicker } from "./StoryTicker";

// Why: the page renders every card on the server, so the first card is in the HTML before any script runs
// (spec §8, the 1.5s target). Embla takes over after hydration. Until then the track is pushed right with a
// CSS margin so card 1 already sits in the middle, and the margin goes once Embla is ready, because Embla centers by
// itself. (It was a translateX: a percentage there is of the whole track, not the viewport, so it stayed on
// after Embla took over and pushed every slide off center and on top of its neighbor, STO-171.)
//   Loop: Embla's `loop` repositions slides with transforms, so the scale and dim live on an inner wrapper.
//   The end card is slot 11, so the loop reads last card → end card → first card (STO-16 design comment).
//   Peeking cards are inert and hidden from screen readers (design.md §3); `inert` also keeps a drag that starts
//   on a peeking card going to Embla, and Embla swallows the click that ends a drag, so swiping never picks.
//   Live prices (STO-33): one Realtime channel for the whole deck patches each card's facts; a 5s clock re-runs the
//   same pure state rule, so an open card whose price stops updating turns into Price delayed without any event.
//   Picking (STO-17): the tap calls place_pick from the browser. A placed pick is patched in from the returned row
//   (the server's side and price) and the balance drops by its stake; router.refresh() then brings the real rows
//   and drops every local patch. A refused pick doesn't show an error: it patches the facts so the same state rule
//   lands on Locked, Ruled out or Price delayed. `pending` is a ref as well as state: state updates after the
//   next render, a second tap in the same frame would slip through, the ref blocks it at once. Live is v1.1.
//   Spacing is padding on each slide, not a CSS `gap`: Embla's loop measures slide widths and ignores a flex gap, so
//   with a gap the looped slides were placed on top of each other mid-swipe (STO-171). 6px each side makes the
//   12px gap, and the 390px column puts the peek at 33px on a phone and on desktop (design.md §3).
//   Story ticker (STO-147): under the cards, driven by `active`; a tap scrolls the cards, which moves the ticker.
const TICK_MS = 5_000;

// Why: no wording for a failed pick is in design.md yet, so these follow SaveError's pattern. Michael to confirm (STO-17 PR).
const PICK_ERROR = {
  network: "Couldn't place that pick. Check your connection and try again.",
  session: "Couldn't place that pick. Reload the page and try again.",
  other: "Couldn't place that pick. Try again.",
} as const;

// A settled card is built with its pick or result, so the type that forbids a Won card without a pick is satisfied here.
// Exported for the pick sheet (STO-251), so a pick's card is built exactly as Stories builds it.
export function cardProps(c: DeckCard, ctx: { stakeCents: number; balanceCents: number }, extra: Partial<StoryCardProps>): StoryCardProps {
  const base = {
    story: c.story, prices: c.prices, pricesUpdatedAt: c.facts.pricesUpdatedAt, stakeCents: ctx.stakeCents, balanceCents: ctx.balanceCents,
    live: c.live ?? null,
    ...extra,
  };
  switch (c.state) {
    case "picked": case "won": case "lost": return { ...base, state: c.state, pick: c.pick! };
    case "final-no-pick": return { ...base, state: c.state, settlement: { hit: c.hit! } };
    default: return { ...base, state: c.state, pick: c.pick };
  }
}

// Where the deck was when you left the tab, for today only (STO-216). Module memory, not storage: it lives as long as
// the page does, so tab switches keep your place, while a reload, a new day or a new device starts at card 1. A server
// render never sees it, so the first paint and hydration always agree.
let lastSlot: { day: string; slot: number } | null = null;

/** The slot to open on: where this day's deck was left, or 0. Clamped, since a refreshed deck can have fewer cards. */
export function resumeSlot(day: string, cardCount: number): number {
  if (!lastSlot || lastSlot.day !== day) return 0;
  return Math.min(lastSlot.slot, cardCount); // cardCount is the end card's slot
}

/** Test hook: forget the remembered place. */
export function forgetSlot() {
  lastSlot = null;
}

export function StoryDeck({ deck }: { deck: LoadedDeck }) {
  const { day, stakeCents } = deck;
  const router = useRouter();
  const wallet = useBalance();
  if (!wallet) throw new Error("StoryDeck needs a BalanceProvider");
  const { balanceCents } = wallet;
  // Out of funds points to the daily claim: "Spin to keep playing" (opens the spin) while it's ready, else when the next one
  // unlocks (design.md §3, STO-22). With no claim status (outside a provider, or the read failed) the card falls back
  // to "You need $5 to pick".
  const claim = useClaim();
  const funds = React.useMemo<Funds>(() => ({ balanceCents, stakeCents }), [balanceCents, stakeCents]);
  const [patches, setPatches] = React.useState<Record<string, MarketPatch>>({});
  // Live stat rows from Realtime (v1.1), keyed by game and by game:player, until the next server load.
  const [liveGames, setLiveGames] = React.useState<Record<string, GameLiveRow>>({});
  const [livePlayers, setLivePlayers] = React.useState<Record<string, PlayerLiveRow>>({});
  // Local facts until the next server load: a placed pick, or what a refused pick told us about the card.
  const [local, setLocal] = React.useState<Record<string, Partial<CardFacts>>>({});
  const [pending, setPending] = React.useState<string | null>(null);
  const inFlight = React.useRef(false);
  const [announcement, setAnnouncement] = React.useState("");
  const regionRef = React.useRef<HTMLDivElement>(null);
  const [failure, setFailure] = React.useState<{ cardId: string; message: string } | null>(null);
  const [nowMs, setNowMs] = React.useState(deck.loadedAt);

  // A new deck from the server (reconnect, state change) already holds the newest rows: drop the patches and restart the clock.
  React.useEffect(() => {
    setPatches({});
    setLiveGames({});
    setLivePlayers({});
    setLocal({});
    setFailure(null);
    setNowMs(deck.loadedAt);
    const start = Date.now();
    // The server's clock plus time elapsed here, so a phone with a wrong clock doesn't mark every price delayed.
    const t = setInterval(() => setNowMs(deck.loadedAt + (Date.now() - start)), TICK_MS);
    return () => clearInterval(t);
  }, [deck]);

  const cards = React.useMemo(
    () =>
      deck.cards.map((c) => {
        const p = patches[c.marketId];
        // Status and result are patched too, so an event that already triggered a refresh doesn't trigger another on every tick.
        const live = p ? { yesCents: p.yesCents, noCents: p.noCents, pricesUpdatedAt: p.pricesUpdatedAt, marketStatus: p.marketStatus, result: p.result } : {};
        const facts: CardFacts = { ...c.facts, ...live, ...local[c.id], live: withLiveRows(c.liveBase, c.facts.live, liveGames, livePlayers) };
        return { ...c, facts, live: liveFor(c.liveBase, facts, nowMs, deck.liveStaleSeconds), ...cardView(facts, nowMs, deck.maxPriceAgeSeconds, funds) };
      }),
    [deck, patches, local, liveGames, livePlayers, nowMs, funds],
  );

  const cardsRef = React.useRef(cards);
  React.useEffect(() => {
    cardsRef.current = cards;
  });
  useLivePrices(
    React.useMemo(() => deck.cards.map((c) => c.marketId), [deck.cards]),
    {
      onChange: (marketId, patch) => {
        setPatches((prev) => ({ ...prev, [marketId]: patch }));
        // A fresh price beats an earlier "prices_stale" from place_pick, so a failed refresh can't leave the card Price delayed.
        const c = cardsRef.current.find((x) => x.marketId === marketId);
        if (c) setLocal((prev) => { if (!prev[c.id] || !("pricesUpdatedAt" in prev[c.id])) return prev; const { pricesUpdatedAt: _, ...rest } = prev[c.id]; return { ...prev, [c.id]: rest }; });
        // A status or result change moves the card to another state (Paused, Settled...) that card_feed decides, not us.
        if (c && (c.facts.marketStatus !== patch.marketStatus || c.facts.result !== patch.result)) router.refresh();
      },
      onResync: () => router.refresh(),
    },
  );

  useFlagExposure("live_stats", cards.some((c) => hasStatsSide(c.state, c.live)));

  useLiveStatsFeed(
    React.useMemo(() => [...new Set(deck.cards.flatMap((c) => (c.liveBase ? [c.liveBase.gameId] : [])))], [deck.cards]),
    deck.liveStaleSeconds !== null,
    {
      onGame: (g) => setLiveGames((prev) => ({ ...prev, [g.game_id]: g })),
      onPlayer: (p) => setLivePlayers((prev) => ({ ...prev, [`${p.game_id}:${p.player_id}`]: p })),
      onResync: () => router.refresh(),
    },
  );

  const onPick = React.useCallback(
    async (cardId: string, side: Side) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setPending(cardId);
      setFailure(null);
      const r = await placePick(cardId, side);
      inFlight.current = false;
      setPending(null);
      switch (r.kind) {
        case "placed":
          setLocal((prev) => ({ ...prev, [cardId]: { pick: { card_id: cardId, side: r.side, price_cents: r.priceCents, stake_cents: r.stakeCents, status: "open" } } }));
          wallet.adjust(-r.stakeCents);
          // The tapped button is now disabled, so focus would fall to <body>: keep it in the deck, and say what happened (design.md §7).
          regionRef.current?.focus();
          setAnnouncement(`Picked ${r.side.toUpperCase()} at ${r.priceCents}%. Pays ${formatMoney(payoutCents(r.priceCents, r.stakeCents))} if it hits.`);
          break;
        case "card":
          setLocal((prev) => ({ ...prev, [cardId]: { ...prev[cardId], ...r.facts } }));
          break;
        case "no-funds":
          wallet.capAt(stakeCents - 1); // the server knows better than our copy of the balance; refresh brings the real number
          break;
        case "already-picked":
          break; // another tab or device got there first: the refresh shows the pick
        case "failed":
          setFailure({ cardId, message: PICK_ERROR[r.reason] });
          return;
      }
      router.refresh();
    },
    [router, wallet, stakeCents],
  );

  // Start where this tab left off today (STO-216): read once at mount so the carousel opens on that card.
  const [startSlot] = React.useState(() => resumeSlot(day, cards.length));
  const [viewportRef, api] = useEmblaCarousel({ loop: true, align: "center", startIndex: startSlot });
  const [active, setActive] = React.useState(startSlot);
  const { seen, markSeen } = useSeen(day);
  const endIndex = cards.length;

  // An error belongs to an Open card; once it is another state (a tick, a Realtime event) it must not come back later.
  React.useEffect(() => {
    if (failure && cards.find((c) => c.id === failure.cardId)?.state !== "open") setFailure(null);
  }, [cards, failure]);

  const onSelect = React.useCallback(() => {
    if (!api) return;
    const i = api.selectedScrollSnap();
    setActive(i);
    lastSlot = { day, slot: i };
    if (i < cards.length) markSeen(cards[i].id);
  }, [api, cards, markSeen, day]);

  React.useEffect(() => {
    if (!api) return;
    onSelect();
    api.on("select", onSelect).on("reInit", onSelect);
    return () => {
      api.off("select", onSelect).off("reInit", onSelect);
    };
  }, [api, onSelect]);

  // Before Embla is ready (server render, first paint) the start card is the active card.
  React.useEffect(() => {
    if (startSlot < cards.length) markSeen(cards[startSlot].id);
  }, [cards, markSeen, startSlot]);

  const unseen = cards.map((c, i) => ({ c, i })).filter(({ c }) => !seen.has(c.id));

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Today's storylines"
      ref={regionRef}
      tabIndex={0}
      className="story-card-size -mx-6"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.preventDefault(); // don't also scroll the page
        if (e.key === "ArrowLeft") api?.scrollPrev();
        if (e.key === "ArrowRight") api?.scrollNext();
      }}
    >
      <p role="status" data-testid="pick-announcement" className="sr-only">{announcement}</p>
      <div ref={viewportRef} className="overflow-hidden pt-4 pb-1">
        <div className="flex" style={api ? undefined : { marginLeft: `calc(50% - ${156 + startSlot * 312}px)` }}>
          {[...cards.map((card) => ({ card })), { card: null }].map((slot, i) => (
            <div
              key={slot.card?.id ?? "end"}
              role="group"
              aria-roledescription="slide"
              aria-label={slot.card ? `${i + 1} of ${cards.length}` : "End of today's storylines"}
              aria-hidden={i === active ? undefined : true}
              inert={i !== active}
              className="min-w-0 shrink-0 grow-0 basis-[312px] px-1.5"
            >
              <div
                className={cn(
                  "origin-center transition-[transform,opacity] duration-200 motion-reduce:transition-opacity",
                  i === active ? "scale-100 opacity-100" : "scale-[0.94] opacity-45 motion-reduce:scale-100",
                )}
              >
                {slot.card ? (
                  <StoryCard
                    {...cardProps(slot.card, { stakeCents, balanceCents }, {
                      busy: pending === slot.card.id,
                      pickError: failure?.cardId === slot.card.id ? failure.message : null,
                      onPick: (side: Side) => void onPick(slot.card!.id, side),
                      claim: claim ? { available: claim.available, busy: claim.busy } : undefined,
                      onClaim: claim ? claim.open : undefined,
                    })}
                  />
                ) : unseen.length === 0 ? (
                  <EndCard variant="all-seen" total={cards.length} picksToday={deck.picksToday} ifAllHitCents={deck.ifAllHitCents} onTrack={() => router.push("/picks")} />
                ) : (
                  <EndCard
                    variant="some-unseen"
                    total={cards.length}
                    unseenCount={unseen.length}
                    shortcuts={unseen.slice(0, MAX_SHORTCUTS).map(({ c, i }) => ({ id: c.id, name: c.story.playerName, line: c.story.lineLabel, position: i + 1 }))}
                    onSelect={(id) => api?.scrollTo(cards.findIndex((c) => c.id === id))}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      <StoryTicker
        active={active}
        onSelect={(slot) => api?.scrollTo(slot)}
        stories={cards.map((c, i) => ({
          id: c.id,
          playerName: c.story.playerName,
          lineLabel: c.story.lineLabel,
          jerseyNumber: c.story.jerseyNumber,
          headshotUrl: c.story.headshotUrl,
          primaryColor: c.story.primaryColor,
          secondaryColor: c.story.secondaryColor,
          pick: c.pick?.side ?? null,
          skipped: i !== active && seen.has(c.id) && !c.pick,
        }))}
      />
    </div>
  );
}
