"use client";

import * as React from "react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { fitSheet, type PickSheetView } from "@/lib/pick-sheet";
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
  const cardHeight = hasFooter ? 488 : 452;
  const isOpen = open && card !== null && view !== null;
  const { ref, fit } = useSheetFit(isOpen, cardHeight);
  return (
    <Drawer open={isOpen} onOpenChange={onOpenChange}>
      <DrawerContent
        ref={ref}
        data-testid="pick-sheet"
        data-halo={view?.halo ?? "none"}
        // 10px sides so the 300px card fits a 320px phone; the sheet scrolls if a short phone can't hold it all.
        className="max-h-[96dvh] gap-3 overflow-y-auto px-2.5 pt-3"
        style={{
          ...(view?.halo ? { backgroundImage: `var(--halo-${view.halo})` } : {}),
          ...(fit ? { bottom: fit.bottom, maxHeight: fit.maxHeight } : {}),
        }}
      >
        {card && view && (
          <>
            <div className="text-center">
              <DrawerTitle className="text-[15px] leading-tight font-bold tracking-normal">{view.title}</DrawerTitle>
              <DrawerDescription className="mt-0.5 text-xs text-text-muted">{view.date}</DrawerDescription>
            </div>
            {/* The card keeps its full height when a footer word stays, and gives the footer row back otherwise. */}
            {/* Shrunk with a transform, not a smaller --card-h, so the card's layout never changes; the negative margin gives
                the freed height back to the sheet. */}
            <div
              className="flex justify-center"
              style={{
                "--card-h": `${cardHeight}px`,
                ...(fit && fit.cardScale < 1
                  ? { transform: `scale(${fit.cardScale})`, transformOrigin: "top center", marginBottom: -cardHeight * (1 - fit.cardScale) }
                  : {}),
              } as React.CSSProperties}
            >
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

// Measures what the browser actually shows while the sheet is open and refits on every change (toolbar showing or
// hiding, rotation, the card loading). A zero-height fixed probe gives where `bottom: 0` lands; visualViewport gives
// the visible strip. Both are in layout-viewport px.
function useSheetFit(open: boolean, cardHeight: number) {
  const [el, setEl] = React.useState<HTMLDivElement | null>(null);
  const [fit, setFit] = React.useState<ReturnType<typeof fitSheet> | null>(null);
  React.useLayoutEffect(() => {
    // Keep the last fit while the sheet slides out (vaul keeps it mounted after open goes false), so it doesn't jump;
    // forget it once the sheet is gone.
    if (!el) {
      setFit(null);
      return;
    }
    if (!open) return;
    const vv = window.visualViewport;
    const probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;left:0;bottom:0;width:0;height:0;pointer-events:none;visibility:hidden";
    document.body.appendChild(probe);
    const measure = () => {
      const next = fitSheet({
        layoutBottom: probe.getBoundingClientRect().bottom,
        viewTop: vv ? vv.offsetTop : 0,
        viewHeight: vv ? vv.height : window.innerHeight,
        naturalHeight: naturalHeight(el),
        cardHeight,
      });
      setFit((prev) =>
        prev && prev.bottom === next.bottom && prev.maxHeight === next.maxHeight && Math.abs(prev.cardScale - next.cardScale) < 0.005 ? prev : next,
      );
    };
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    // First fit before paint, so the sheet never shows a frame under the toolbar.
    measure();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    // Every browser we ship to has ResizeObserver; jsdom doesn't.
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    for (const child of Array.from(el.children)) ro?.observe(child);
    return () => {
      cancelAnimationFrame(frame);
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      ro?.disconnect();
      probe.remove();
    };
  }, [open, el, cardHeight]);
  return { ref: setEl, fit };
}

// The sheet's height with the card at full size. Not scrollHeight: the card's halo and 3D faces overflow it. A
// transform doesn't change offsetHeight, so the card's wrapper still counts at full size. Assumes the sheet stays a
// flex column whose direct children are spaced by its gap alone (no child margins): change that and update this.
function naturalHeight(el: HTMLElement): number {
  const cs = getComputedStyle(el);
  const kids = Array.from(el.children) as HTMLElement[];
  const gap = parseFloat(cs.rowGap) || 0;
  const content = kids.reduce((sum, k) => sum + k.offsetHeight, 0) + gap * Math.max(0, kids.length - 1);
  return content + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
}
