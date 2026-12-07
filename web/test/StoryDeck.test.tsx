import { render, screen, within, fireEvent } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StoryDeck } from "@/components/storyline/StoryDeck";
import type { LoadedDeck } from "@/lib/load-deck";
import { STORY } from "@/app/dev/components/sample-data";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

// Embla needs layout, which jsdom lacks: stand in a controllable fake with the same surface the deck uses.
const embla = vi.hoisted(() => {
  const handlers: Record<string, Array<() => void>> = {};
  const api = {
    selected: 0,
    selectedScrollSnap() { return api.selected; },
    scrollTo: vi.fn((i: number) => { api.selected = i; handlers.select?.forEach((h) => h()); }),
    scrollNext: vi.fn(), scrollPrev: vi.fn(),
    on(e: string, h: () => void) { (handlers[e] ??= []).push(h); return api; },
    off(e: string, h: () => void) { handlers[e] = (handlers[e] ?? []).filter((x) => x !== h); return api; },
  };
  return api;
});
vi.mock("embla-carousel-react", () => ({ default: () => [() => {}, embla] }));

const card = (n: number, over = {}) => ({
  id: `c${n}`,
  story: { ...STORY, playerName: `Player ${n}`, lineLabel: `${n}+ PTS` },
  state: "open" as const,
  prices: { yesCents: 58, noCents: 42 },
  ...over,
});
const deck = (n = 3): LoadedDeck => ({ day: "2026-12-07", stakeCents: 500, picksToday: 0, ifAllHitCents: 0, cards: Array.from({ length: n }, (_, i) => card(i + 1)) });

beforeEach(() => {
  localStorage.clear();
  embla.selected = 0;
  push.mockClear();
  embla.scrollTo.mockClear(); embla.scrollNext.mockClear(); embla.scrollPrev.mockClear();
});

describe("StoryDeck", () => {
  it("renders every card plus the end card as the last slot, and only the active slide is reachable", () => {
    const { container } = render(<StoryDeck deck={deck()} />);
    const slides = container.querySelectorAll('[aria-roledescription="slide"]');
    expect(slides).toHaveLength(4);
    expect(slides[3].querySelector('[aria-label="End of today\'s storylines"]')).not.toBeNull();
    expect([...slides].map((s) => s.hasAttribute("inert"))).toEqual([false, true, true, true]);
    expect([...slides].map((s) => s.getAttribute("aria-hidden"))).toEqual([null, "true", "true", "true"]);
  });

  it("shows Yes/No prices and the payout lines from the page-load prices", () => {
    render(<StoryDeck deck={deck(1)} />);
    expect(screen.getByText(/YES pays \$8\.62/)).toBeInTheDocument();
  });

  it("clicking a price button makes no pick: there is no pick handler in this screen", () => {
    const { container } = render(<StoryDeck deck={deck(1)} />);
    const yes = within(container.querySelector("article")!).getAllByRole("button")[0];
    fireEvent.click(yes);
    expect(container.querySelector('[data-state="picked"]')).toBeNull();
  });

  it("counts the active card as seen, and the end card lists what is left with shortcuts", () => {
    embla.selected = 5; // on the end card
    render(<StoryDeck deck={deck(5)} />);
    expect(screen.getByText("4 storylines left")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Player 2/ })).toBeInTheDocument();
    expect(screen.getByText("+1 more")).toBeInTheDocument();
  });

  it("a shortcut jumps to that card", () => {
    embla.selected = 3;
    render(<StoryDeck deck={deck(3)} />);
    fireEvent.click(screen.getByRole("button", { name: /Player 3/ }));
    expect(embla.scrollTo).toHaveBeenCalledWith(2);
  });

  it("restores seen cards after a reload on the same day, and shows All caught up once all are seen", () => {
    localStorage.setItem("storyline:seen:2026-12-07", JSON.stringify(["c1", "c2", "c3"]));
    embla.selected = 3;
    render(<StoryDeck deck={deck(3)} />);
    expect(screen.getByText("All caught up")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Track my picks" }));
    expect(push).toHaveBeenCalledWith("/picks");
  });

  it("All caught up shows the user's real picks and what they'd collect", () => {
    embla.selected = 3;
    localStorage.setItem("storyline:seen:2026-12-07", JSON.stringify(["c1", "c2", "c3"]));
    render(<StoryDeck deck={{ ...deck(3), picksToday: 2, ifAllHitCents: 2112 }} />);
    expect(screen.getByText("2")).toBeInTheDocument();
    expect(screen.getByText("$21.12")).toBeInTheDocument();
  });

  it("arrow keys move the carousel the right way", () => {
    const { container } = render(<StoryDeck deck={deck(3)} />);
    const region = container.querySelector("[role=region]")!;
    fireEvent.keyDown(region, { key: "ArrowRight" });
    expect(embla.scrollNext).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(region, { key: "ArrowLeft" });
    expect(embla.scrollPrev).toHaveBeenCalledTimes(1);
  });

  it("yesterday's seen set does not count today", () => {
    localStorage.setItem("storyline:seen:2026-12-06", JSON.stringify(["c1", "c2", "c3"]));
    embla.selected = 3;
    render(<StoryDeck deck={deck(3)} />);
    expect(screen.getByText("2 storylines left")).toBeInTheDocument();
  });

  it("renders the state the deck chose, and only an open card offers a pick", () => {
    const d = deck(3);
    d.cards[0] = card(1, { state: "price-delayed", prices: null });
    d.cards[1] = card(2, { state: "ruled-out" });
    d.cards[2] = card(3, { state: "paused" });
    const { container } = render(<StoryDeck deck={d} />);
    expect([...container.querySelectorAll("article")].map((a) => a.getAttribute("data-state"))).toEqual(["price-delayed", "ruled-out", "paused"]);
    expect(container.querySelectorAll("article button:not([disabled])")).toHaveLength(0);
  });
});
