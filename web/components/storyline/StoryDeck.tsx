"use client";

import * as React from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useRouter } from "next/navigation";
import type { LoadedDeck } from "@/lib/load-deck";
import { useSeen } from "@/lib/seen";
import { cn } from "@/lib/utils";
import { EndCard, MAX_SHORTCUTS } from "./EndCard";
import { StoryCard } from "./StoryCard";

// Why: the page renders every card on the server, so the first card is in the HTML before any script runs
// (spec §8, the 1.5s target). Embla takes over after hydration. Until then the track is pushed right with a
// CSS transform so card 1 already sits in the middle; Embla's own inline transform replaces it, so nothing jumps.
//   Loop: Embla's `loop` repositions slides with transforms, so the scale and dim live on an inner wrapper.
//   The end card is slot 11, so the loop reads last card → end card → first card (STO-16 design comment).
//   Peeking cards are inert and hidden from screen readers (design.md §3); `inert` also keeps a drag that starts
//   on a peeking card going to Embla, and Embla swallows the click that ends a drag, so swiping never picks.
//   Non-open states are STO-33's: every card that isn't open shows the plain Locked footer with disabled buttons.
export function StoryDeck({ deck }: { deck: LoadedDeck }) {
  const { cards, day, stakeCents } = deck;
  const router = useRouter();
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
        if (e.key === "ArrowLeft") api?.scrollPrev();
        if (e.key === "ArrowRight") api?.scrollNext();
      }}
    >
      <div ref={viewportRef} className="overflow-hidden py-3">
        <div className="flex gap-2 [transform:translateX(calc((100%-300px)/2))]">
          {[...cards.map((card) => ({ card })), { card: null }].map((slot, i) => (
            <div
              key={slot.card?.id ?? "end"}
              role="group"
              aria-roledescription="slide"
              aria-label={slot.card ? `${i + 1} of ${cards.length}` : "End of today's storylines"}
              aria-hidden={i === active ? undefined : true}
              inert={i !== active}
              className="min-w-0 shrink-0 grow-0 basis-[300px]"
            >
              <div
                className={cn(
                  "origin-center transition-[transform,opacity] duration-200 motion-reduce:transition-none",
                  i === active ? "scale-100 opacity-100" : "scale-[0.94] opacity-45",
                )}
              >
                {slot.card ? (
                  slot.card.open && slot.card.prices ? (
                    <StoryCard state="open" story={slot.card.story} prices={slot.card.prices} stakeCents={stakeCents} />
                  ) : (
                    <StoryCard
                      state={slot.card.open ? "price-delayed" : "locked"}
                      story={slot.card.story}
                      prices={slot.card.prices}
                      stakeCents={stakeCents}
                    />
                  )
                ) : unseen.length === 0 ? (
                  <EndCard variant="all-seen" picksToday={0} ifAllHitCents={0} onTrack={() => router.push("/picks")} />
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
