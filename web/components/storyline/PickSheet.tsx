"use client";

import * as React from "react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import type { PickSheetView } from "@/lib/pick-sheet";
import { cn } from "@/lib/utils";
import { StatTile } from "./StatTile";
import { StoryCard, type StoryCardProps } from "./StoryCard";

// Why (STO-251, design.md §6): tapping a pick in My Picks opens its story card in a glass sheet, plus a receipt the
// list has no room for: stake, what came back, Return, and when the pick was made. It is the real StoryCard in the
// pick's current state, built by the same buildDeck as Stories, so it opens on the same stats side during and after a game (STO-23, STO-256).
// The card drops its footer (compactFooter): the tiles carry the money. No title bar or X: like the profile sheet it
// closes by dragging down, tapping the scrim or Escape (vaul/Radix), and the drag follows the finger.
// Won and lost sheets glow from behind the card (--halo-win / --halo-loss, Michael Dec 18: celebrate wins, softer losses).
export function PickSheet({
  open,
  onOpenChange,
  card,
  view,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The pick's card, or null while nothing is selected. */
  card: StoryCardProps | null;
  view: PickSheetView | null;
}) {
  // A card with a stats side keeps its footer row: the flip button lives there (v1.1).
  const hasFooter = card && card.state !== "loading" && (["ruled-out", "void", "paused", "price-delayed"].includes(card.state) || !!card.live);
  return (
    <Drawer open={open && card !== null && view !== null} onOpenChange={onOpenChange}>
      <DrawerContent
        data-testid="pick-sheet"
        data-halo={view?.halo ?? "none"}
        // 10px sides so the 300px card fits a 320px phone; the sheet scrolls if a short phone can't hold it all.
        className="max-h-[96dvh] gap-3 overflow-y-auto px-2.5 pt-3"
        style={view?.halo ? { backgroundImage: `var(--halo-${view.halo})` } : undefined}
      >
        {card && view && (
          <>
            <div className="text-center">
              <DrawerTitle className="text-[15px] leading-tight font-bold tracking-normal">{view.title}</DrawerTitle>
              <DrawerDescription className="mt-0.5 text-xs text-text-muted">{view.date}</DrawerDescription>
            </div>
            {/* The card keeps its full height when a footer word stays, and gives the footer row back otherwise. */}
            <div className="flex justify-center" style={{ "--card-h": hasFooter ? "488px" : "452px" } as React.CSSProperties}>
              {card.state === "loading" ? <StoryCard state="loading" /> : <StoryCard {...card} compactFooter />}
            </div>
            <div className="flex gap-2">
              {view.tiles.map((t) => (
                <StatTile key={t.label} label={t.label} value={t.value} tone={t.tone} className={cn("min-w-0 px-3 [&>span:last-child]:text-2xl")} />
              ))}
            </div>
            <p className="text-center text-xs text-text-muted">{view.pickedLine}</p>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
