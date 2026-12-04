"use client";

import * as React from "react";
import useEmblaCarousel, { type UseEmblaCarouselType } from "embla-carousel-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Api = UseEmblaCarouselType[1];

const CarouselContext = React.createContext<{
  viewportRef: UseEmblaCarouselType[0];
  api: Api;
  canPrev: boolean;
  canNext: boolean;
} | null>(null);

function useCarousel() {
  const ctx = React.useContext(CarouselContext);
  if (!ctx) throw new Error("Carousel parts must be inside <Carousel>");
  return ctx;
}

// Why: Embla does the swipe physics; arrow keys and 44px buttons give a non-gesture path (design.md §7).
export function Carousel({ className, children, onKeyDownCapture, ...props }: React.ComponentProps<"div">) {
  const [viewportRef, api] = useEmblaCarousel({ align: "center" });
  const [canPrev, setCanPrev] = React.useState(false);
  const [canNext, setCanNext] = React.useState(false);

  React.useEffect(() => {
    if (!api) return;
    const sync = () => {
      setCanPrev(api.canScrollPrev());
      setCanNext(api.canScrollNext());
    };
    sync();
    api.on("select", sync).on("reInit", sync);
    return () => {
      api.off("select", sync).off("reInit", sync);
    };
  }, [api]);

  return (
    <CarouselContext.Provider value={{ viewportRef, api, canPrev, canNext }}>
      <div
        role="region"
        aria-roledescription="carousel"
        className={cn("relative", className)}
        {...props}
        onKeyDownCapture={(e) => {
          onKeyDownCapture?.(e);
          // Arrow keys move the caret in a text field; only steal them from everything else.
          if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
          if (e.key === "ArrowLeft") api?.scrollPrev();
          if (e.key === "ArrowRight") api?.scrollNext();
        }}
      >
        {children}
      </div>
    </CarouselContext.Provider>
  );
}

export function CarouselContent({ className, ...props }: React.ComponentProps<"div">) {
  const { viewportRef } = useCarousel();
  return (
    <div ref={viewportRef} className="overflow-hidden">
      <div className={cn("flex gap-3", className)} {...props} />
    </div>
  );
}

export function CarouselItem({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      role="group"
      aria-roledescription="slide"
      className={cn("min-w-0 shrink-0 grow-0 basis-full", className)}
      {...props}
    />
  );
}

export function CarouselPrevious({ className, ...props }: React.ComponentProps<typeof Button>) {
  const { api, canPrev } = useCarousel();
  return (
    <Button variant="secondary" size="icon" aria-label="Previous" disabled={!canPrev} onClick={() => api?.scrollPrev()} className={className} {...props}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3L5 8l5 5" /></svg>
    </Button>
  );
}

export function CarouselNext({ className, ...props }: React.ComponentProps<typeof Button>) {
  const { api, canNext } = useCarousel();
  return (
    <Button variant="secondary" size="icon" aria-label="Next" disabled={!canNext} onClick={() => api?.scrollNext()} className={className} {...props}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3l5 5-5 5" /></svg>
    </Button>
  );
}
