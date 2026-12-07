"use client";

import * as React from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useRouter } from "next/navigation";
import { cardView, type DeckCard } from "@/lib/deck";
import { useLivePrices, type MarketPatch } from "@/lib/live-prices";
import type { LoadedDeck } from "@/lib/load-deck";
import { useSeen } from "@/lib/seen";
import { cn } from "@/lib/utils";
import { EndCard, MAX_SHORTCUTS } from "./EndCard";
import { StoryCard, type StoryCardProps } from "./StoryCard";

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
//   Picked and Out of funds are STO-17's; Live is v1.1.
//   Spacing is padding on each slide, not a CSS `gap`: Embla's loop measures slide widths and ignores a flex gap, so
//   with a gap the looped slides were placed on top of each other mid-swipe (STO-171). 6px each side makes the
//   12px gap, and the 390px column puts the peek at 33px on a phone and on desktop (design.md §3).
const TICK_MS = 5_000;

// A settled card is built with its pick or result, so the type that forbids a Won card without a pick is satisfied here.
function cardProps(c: DeckCard, stakeCents: number): StoryCardProps {
  const base = { story: c.story, prices: c.prices, stakeCents };
  switch (c.state) {
    case "won": case "lost": return { ...base, state: c.state, pick: c.pick! };
    case "final-no-pick": return { ...base, state: c.state, settlement: { hit: c.hit! } };
    default: return { ...base, state: c.state, pick: c.pick };
  }
}

export function StoryDeck({ deck }: { deck: LoadedDeck }) {
  const { day, stakeCents } = deck;
  const router = useRouter();
  const [patches, setPatches] = React.useState<Record<string, MarketPatch>>({});
  const [nowMs, setNowMs] = React.useState(deck.loadedAt);

  // A new deck from the server (reconnect, state change) already holds the newest rows: drop the patches and restart the clock.
  React.useEffect(() => {
    setPatches({});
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
        if (!p) return { ...c, ...cardView(c.facts, nowMs, deck.maxPriceAgeSeconds) };
        // Status and result are patched too, so an event that already triggered a refresh doesn't trigger another on every tick.
        const facts = { ...c.facts, yesCents: p.yesCents, noCents: p.noCents, pricesUpdatedAt: p.pricesUpdatedAt, marketStatus: p.marketStatus, result: p.result };
        return { ...c, facts, ...cardView(facts, nowMs, deck.maxPriceAgeSeconds) };
      }),
    [deck, patches, nowMs],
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
        // A status or result change moves the card to another state (Paused, Settled...) that card_feed decides, not us.
        const c = cardsRef.current.find((x) => x.marketId === marketId);
        if (c && (c.facts.marketStatus !== patch.marketStatus || c.facts.result !== patch.result)) router.refresh();
      },
      onResync: () => router.refresh(),
    },
  );

  const [viewportRef, api] = useEmblaCarousel({ loop: true, align: "center" });
  const [active, setActive] = React.useState(0);
  const { seen, markSeen } = useSeen(day);
  const endIndex = cards.length;

  const onSelect = React.useCallback(() => {
    if (!api) return;
    const i = api.selectedScrollSnap();
    setActive(i);
    if (i < cards.length) markSeen(cards[i].id);
  }, [api, cards, markSeen]);

  React.useEffect(() => {
    if (!api) return;
    onSelect();
    api.on("select", onSelect).on("reInit", onSelect);
    return () => {
      api.off("select", onSelect).off("reInit", onSelect);
    };
  }, [api, onSelect]);

  // Before Embla is ready (server render, first paint) card 1 is the active card.
  React.useEffect(() => {
    if (cards.length) markSeen(cards[0].id);
  }, [cards, markSeen]);

  const unseen = cards.map((c, i) => ({ c, i })).filter(({ c }) => !seen.has(c.id));

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Today's storylines"
      tabIndex={0}
      className="-mx-6"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.preventDefault(); // don't also scroll the page
        if (e.key === "ArrowLeft") api?.scrollPrev();
        if (e.key === "ArrowRight") api?.scrollNext();
      }}
    >
      <div ref={viewportRef} className="overflow-hidden pt-4 pb-3">
        <div className={cn("flex", !api && "ml-[calc(50%-156px)]")}>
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
                  <StoryCard {...cardProps(slot.card, stakeCents)} />
                ) : unseen.length === 0 ? (
                  <EndCard variant="all-seen" picksToday={deck.picksToday} ifAllHitCents={deck.ifAllHitCents} onTrack={() => router.push("/picks")} />
                ) : (
                  <EndCard
                    variant="some-unseen"
                    unseenCount={unseen.length}
                    shortcuts={unseen.slice(0, MAX_SHORTCUTS).map(({ c }) => ({ id: c.id, label: `${c.story.playerName} · ${c.story.lineLabel}` }))}
                    onSelect={(id) => api?.scrollTo(cards.findIndex((c) => c.id === id))}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
