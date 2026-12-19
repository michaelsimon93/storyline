import * as React from "react";
import { act, render as rtlRender, screen, within, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { StoryDeck, forgetSlot } from "@/components/storyline/StoryDeck";
import { cardView, type CardFacts, type DeckCard } from "@/lib/deck";
import type { LoadedDeck } from "@/lib/load-deck";
import { STORY } from "@/app/dev/components/sample-data";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

// A stand-in Realtime channel the tests can fire: the deck should open ONE, filtered to its market ids.
const rt = vi.hoisted(() => {
  const state = {
    filter: null as null | Record<string, string>,
    onUpdate: null as null | ((p: { new: Record<string, unknown> }) => void),
    onStatus: null as null | ((s: string) => void),
    channels: 0,
    removed: 0,
    rpc: vi.fn(),
  };
  return state;
});
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const channel = {
      on(_t: string, filter: Record<string, string>, cb: (p: { new: Record<string, unknown> }) => void) { rt.filter = filter; rt.onUpdate = cb; return channel; },
      subscribe(cb: (s: string) => void) { rt.onStatus = cb; return channel; },
    };
    return { rpc: (name: string, args: unknown) => rt.rpc(name, args), channel: () => { rt.channels++; return channel; }, removeChannel: () => { rt.removed++; return Promise.resolve("ok"); } };
  },
}));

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
const emblaOptions = vi.hoisted(() => ({ last: null as null | { startIndex?: number } }));
vi.mock("embla-carousel-react", () => ({ default: (opts: { startIndex?: number }) => { emblaOptions.last = opts; return [() => {}, embla]; } }));

// Every deck lives under the layout's BalanceProvider; `Balance` shows what the header chip would.
function Balance() { return <output data-testid="balance">{useBalance()!.balanceCents}</output>; }
const render = (ui: React.ReactElement, serverCents = 2000) =>
  rtlRender(<BalanceProvider serverCents={serverCents}><Balance />{ui}</BalanceProvider>);

const NOW = Date.parse("2026-12-07T20:00:30Z");
const FACTS: CardFacts = {
  feedState: "open", lockAt: "2026-12-08T00:30:00Z", isOut: false, yesCents: 58, noCents: 42, pricesUpdatedAt: "2026-12-07T20:00:00Z",
  marketStatus: "open", result: null, pick: null,
};
const card = (n: number, over: Partial<CardFacts> = {}): DeckCard => {
  const facts = { ...FACTS, ...over };
  return { id: `c${n}`, marketId: `m${n}`, story: { ...STORY, playerName: `Player ${n}`, lineLabel: `${n}+ PTS` }, facts, ...cardView(facts, NOW, 900) };
};
const deck = (n = 3): LoadedDeck => ({
  day: "2026-12-07", stakeCents: 500, maxPriceAgeSeconds: 900, loadedAt: NOW, picksToday: 0, ifAllHitCents: 0, liveStaleSeconds: null,
  cards: Array.from({ length: n }, (_, i) => card(i + 1)),
});

beforeEach(() => {
  localStorage.clear();
  forgetSlot();
  embla.selected = 0;
  push.mockClear(); refresh.mockClear();
  rt.filter = null; rt.onUpdate = null; rt.onStatus = null; rt.channels = 0; rt.removed = 0; rt.rpc.mockReset();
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

  it("spaces slides with padding, not a flex gap, because Embla's loop ignores a gap and stacks looped slides (STO-171)", () => {
    const { container } = render(<StoryDeck deck={deck()} />);
    const slides = [...container.querySelectorAll<HTMLElement>('[aria-roledescription="slide"]')];
    expect(slides.every((s) => s.className.includes("px-1.5") && s.className.includes("basis-[312px]"))).toBe(true);
    expect(slides[0].parentElement!.className).not.toMatch(/\bgap-/);
    expect(slides[0].parentElement!.className).not.toContain("translateX"); // a % there is of the whole track and fights Embla's centering
  });

  it("shows Yes/No prices and the payout lines from the page-load prices", () => {
    render(<StoryDeck deck={deck(1)} />);
    expect(screen.getByText(/YES pays \$8\.62/)).toBeInTheDocument();
  });

  const pickRow = (side: "yes" | "no", price: number) => ({ data: { side, price_cents: price, stake_cents: 500, status: "open" }, error: null });
  const tapYes = (container: HTMLElement) => fireEvent.click(within(container.querySelector("article")!).getAllByRole("button")[0]);

  it("a tap calls place_pick with no max price, then shows the server's price (not the one on screen) and lowers the balance", async () => {
    rt.rpc.mockResolvedValue(pickRow("yes", 61)); // the screen said 58
    const { container } = render(<StoryDeck deck={deck(1)} />);
    tapYes(container);
    await waitFor(() => expect(container.querySelector('[data-state="picked"]')).not.toBeNull());
    expect(rt.rpc).toHaveBeenCalledWith("place_pick", { p_card_id: "c1", p_side: "yes" });
    expect(screen.getByText(/\$5 pays \$8\.20 if it hits/)).toBeInTheDocument();
    expect(screen.getByTestId("pick-announcement")).toHaveTextContent("Picked YES at 61%. Pays $8.20 if it hits."); // announced
    expect(container.querySelector("[role=region]")).toHaveFocus(); // focus stays in the deck
    expect(screen.getByTestId("balance")).toHaveTextContent("1500");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("a double tap places one pick: the second tap is ignored while the first is in flight", async () => {
    let done!: (v: unknown) => void;
    rt.rpc.mockReturnValue(new Promise((r) => { done = r; }));
    const { container } = render(<StoryDeck deck={deck(1)} />);
    const [yes, no] = within(container.querySelector("article")!).getAllByRole("button");
    fireEvent.click(yes);
    fireEvent.click(no);
    fireEvent.click(yes);
    expect(rt.rpc).toHaveBeenCalledTimes(1);
    expect(container.querySelector("article")).toHaveAttribute("aria-busy", "true");
    await act(async () => { done(pickRow("yes", 58)); });
    expect(rt.rpc).toHaveBeenCalledTimes(1);
  });

  it("a balance under $5 shows Out of funds with disabled buttons and makes no call", () => {
    const { container } = render(<StoryDeck deck={deck(1)} />, 499);
    const article = container.querySelector("article")!;
    expect(article).toHaveAttribute("data-state", "out-of-funds");
    expect(screen.getByText(/You need \$5 to pick\. You have \$4\.99\./)).toBeInTheDocument();
    for (const b of within(article).getAllByRole("button")) expect(b).toBeDisabled();
  });

  it("a pick after tip-off turns the card Locked instead of showing an error", async () => {
    rt.rpc.mockResolvedValue({ data: null, error: { message: "card_not_open:locked" } });
    const { container } = render(<StoryDeck deck={deck(1)} />);
    tapYes(container);
    await waitFor(() => expect(container.querySelector('[data-state="locked"]')).not.toBeNull());
    expect(screen.getByText("Picks closed at tip-off")).toBeInTheDocument();
    expect(screen.getByTestId("balance")).toHaveTextContent("2000"); // nothing was taken
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["card_not_open:out", "paused", "Picks paused until trading resumes"],
    ["prices_stale", "price-delayed", "Price may be out of date"],
  ])("%s turns the card %s", async (message, state, text) => {
    rt.rpc.mockResolvedValue({ data: null, error: { message } });
    const { container } = render(<StoryDeck deck={deck(1)} />);
    tapYes(container);
    await waitFor(() => expect(container.querySelector(`[data-state="${state}"]`)).not.toBeNull());
    expect(screen.getByText(new RegExp(text))).toBeInTheDocument();
    // The last price stays on the buttons after a refusal; it is never blanked.
    expect(within(container.querySelector("article") as HTMLElement).getByText("58%")).toBeInTheDocument();
  });

  it("insufficient_funds from the server turns the card Out of funds even if our balance was stale", async () => {
    rt.rpc.mockResolvedValue({ data: null, error: { message: "insufficient_funds" } });
    const { container } = render(<StoryDeck deck={deck(1)} />);
    tapYes(container);
    await waitFor(() => expect(container.querySelector('[data-state="out-of-funds"]')).not.toBeNull());
  });

  it("a failed call keeps the buttons live and says so, and a retry can still place the pick", async () => {
    rt.rpc.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(pickRow("yes", 58));
    const { container } = render(<StoryDeck deck={deck(1)} />);
    tapYes(container);
    expect(await screen.findByText(/Couldn't place that pick\. Check your connection/)).toBeInTheDocument();
    expect(container.querySelector('[data-state="open"]')).not.toBeNull();
    expect(refresh).not.toHaveBeenCalled();
    tapYes(container);
    await waitFor(() => expect(container.querySelector('[data-state="picked"]')).not.toBeNull());
  });

  it("fresh live prices win over an earlier prices_stale, so a failed refresh can't leave the card Price delayed", async () => {
    rt.rpc.mockResolvedValue({ data: null, error: { message: "prices_stale" } });
    const { container } = render(<StoryDeck deck={deck(1)} />);
    tapYes(container);
    await waitFor(() => expect(container.querySelector('[data-state="price-delayed"]')).not.toBeNull());
    act(() => rt.onUpdate!({ new: { id: "m1", yes_ask_cents: 60, no_ask_cents: 40, prices_updated_at: "2026-12-07T20:00:29Z", status: "open", result: null } }));
    expect(container.querySelector('[data-state="open"]')).not.toBeNull();
  });

  it("a card that already has a pick shows it, with no live buttons", () => {
    const own = { card_id: "c1", side: "no" as const, price_cents: 40, stake_cents: 500, status: "open" as const };
    const facts = { ...FACTS, pick: own };
    const d = { ...deck(1), cards: [{ id: "c1", marketId: "m1", story: STORY, facts, ...cardView(facts, NOW, 900) }] };
    const { container } = render(<StoryDeck deck={d} />);
    expect(container.querySelector('[data-state="picked"]')).not.toBeNull();
    for (const b of within(container.querySelector("article")!).getAllByRole("button")) expect(b).toBeDisabled();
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
    expect(screen.getByText("2 of 3")).toBeInTheDocument();
    expect(screen.getByText("$21.12")).toBeInTheDocument();
  });

  it("the ticker follows the carousel, across the loop, and a tap on a chip moves the cards without placing a pick", () => {
    render(<StoryDeck deck={deck(3)} />);
    const ticker = screen.getByTestId("story-ticker");
    const current = () => within(ticker).getAllByRole("button").find((b) => b.getAttribute("aria-current"))!;
    expect(current()).toHaveAccessibleName("1, 1+ PTS, open");
    act(() => embla.scrollTo(3)); // swiped to the end card
    expect(current()).toHaveAccessibleName("Wrap up");
    fireEvent.click(within(ticker).getByRole("button", { name: /^1,/ })); // #1 sits right of Wrap up
    expect(embla.scrollTo).toHaveBeenLastCalledWith(0);
    expect(current()).toHaveAccessibleName("1, 1+ PTS, open");
    expect(rt.rpc).not.toHaveBeenCalled();
  });

  it("a ticker chip shows the pick, and a card swiped past without a pick reads as skipped", () => {
    const own = { card_id: "c2", side: "yes" as const, price_cents: 58, stake_cents: 500, status: "open" as const };
    const d = deck(3);
    d.cards[1] = { ...d.cards[1], facts: { ...d.cards[1].facts, pick: own }, ...cardView({ ...d.cards[1].facts, pick: own }, NOW, 900) };
    render(<StoryDeck deck={d} />);
    act(() => embla.scrollTo(2));
    const ticker = screen.getByTestId("story-ticker");
    expect(within(ticker).getByRole("button", { name: "1, 1+ PTS, skipped" })).toBeInTheDocument();
    expect(within(ticker).getByRole("button", { name: "2, 2+ PTS, picked YES" })).toBeInTheDocument();
  });

  it("coming back to the Stories tab opens on the card you left, for today only (STO-216)", () => {
    const first = render(<StoryDeck deck={deck(5)} />);
    expect(emblaOptions.last?.startIndex).toBe(0);
    act(() => embla.scrollTo(3));
    first.unmount();
    embla.selected = 3; // Embla honors startIndex; the fake just reports it
    render(<StoryDeck deck={deck(5)} />);
    expect(emblaOptions.last?.startIndex).toBe(3);
    expect(screen.getByRole("group", { name: "4 of 5" })).not.toHaveAttribute("inert");
  });

  it("a new day, or a deck that shrank, doesn't open past the right place", () => {
    const first = render(<StoryDeck deck={deck(5)} />);
    act(() => embla.scrollTo(4));
    first.unmount();
    const shorter = render(<StoryDeck deck={deck(2)} />);
    expect(emblaOptions.last?.startIndex).toBe(2); // the end card of a 2-card deck
    shorter.unmount();
    render(<StoryDeck deck={{ ...deck(5), day: "2026-12-08" }} />);
    expect(emblaOptions.last?.startIndex).toBe(0);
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
    d.cards[0] = card(1, { yesCents: null });
    d.cards[1] = card(2, { feedState: "out", isOut: true });
    d.cards[2] = card(3, { feedState: "out" });
    const { container } = render(<StoryDeck deck={d} />);
    expect(states(container)).toEqual(["price-delayed", "ruled-out", "paused"]);
    expect(container.querySelectorAll("article button:not([disabled])")).toHaveLength(0);
  });
});

const states = (c: HTMLElement) => [...c.querySelectorAll("article")].map((a) => a.getAttribute("data-state"));
const pick = { card_id: "c", side: "yes" as const, price_cents: 58, stake_cents: 500, status: "open" as const };

describe("StoryDeck: every state a card can reach", () => {
  it.each([
    ["locked, with the user's pick", { feedState: "locked", pick }, "locked", /Your YES at 58%/],
    ["locked, no pick", { feedState: "locked" }, "locked", /Picks closed at tip-off/],
    ["final, result pending", { feedState: "final_pending", pick }, "final-pending", /Result pending/],
    ["settled, won", { feedState: "settled", result: "yes", pick }, "won", /WON · \$8\.62$/],
    ["settled, lost", { feedState: "settled", result: "no", pick }, "lost", /LOST · \$5\.00/],
    ["settled, void", { feedState: "settled", result: "scalar", pick: { ...pick, status: "void" } }, "void", /refunded/],
    ["settled, no pick (state 11)", { feedState: "settled", result: "yes" }, "final-no-pick", /Final · YES hit\. You didn't pick this one\./],
  ] as const)("%s", (_n, over, want, footer) => {
    const d = deck(1);
    d.cards[0] = card(1, over as Partial<CardFacts>);
    const { container } = render(<StoryDeck deck={d} />);
    expect(states(container)).toEqual([want]);
    expect(container.querySelector("article")!.textContent).toMatch(footer);
    expect(container.querySelectorAll("article button:not([disabled])")).toHaveLength(0);
  });
});

describe("StoryDeck: live prices (STO-33)", () => {
  afterEach(() => vi.useRealTimers());
  const update = (over: Record<string, unknown>) => act(() => rt.onUpdate!({ new: { id: "m1", yes_ask_cents: 58, no_ask_cents: 42, prices_updated_at: "2026-12-07T20:00:00Z", status: "open", result: null, ...over } }));

  it("opens one channel for the whole deck, filtered to today's markets, and closes it on unmount", () => {
    const { unmount } = render(<StoryDeck deck={deck(3)} />);
    expect(rt.channels).toBe(1);
    expect(rt.filter).toMatchObject({ event: "UPDATE", table: "markets", filter: "id=in.(m1,m2,m3)" });
    unmount();
    expect(rt.removed).toBe(1);
  });

  it("swiping between cards doesn't touch the subscription", () => {
    render(<StoryDeck deck={deck(3)} />);
    act(() => embla.scrollTo(2));
    expect(rt.channels).toBe(1);
    expect(rt.removed).toBe(0);
  });

  it("shows a new price from Realtime on the right card", () => {
    const { container } = render(<StoryDeck deck={deck(2)} />);
    update({ id: "m2", yes_ask_cents: 71, no_ask_cents: 29 });
    const second = container.querySelectorAll("article")[1];
    expect(within(second as HTMLElement).getByText("71%")).toBeInTheDocument();
    expect(within(container.querySelectorAll("article")[0] as HTMLElement).getByText("58%")).toBeInTheDocument();
  });

  it("a card whose price stops updating turns Price delayed with its buttons off but its last price still shown, and a fresh price brings it back", () => {
    vi.useFakeTimers();
    const { container } = render(<StoryDeck deck={deck(1)} />);
    expect(states(container)).toEqual(["open"]);
    act(() => { vi.advanceTimersByTime(880_000); }); // 910s since the price was written, limit 900s (15 min)
    expect(states(container)).toEqual(["price-delayed"]);
    expect(screen.getByText(/^Last updated \d+:\d\d [AP]M ET$/)).toBeInTheDocument();
    expect(screen.queryByText("—")).toBeNull();
    expect(within(container.querySelector("article") as HTMLElement).getByText("58%")).toBeInTheDocument();
    expect(container.querySelectorAll("article button:not([disabled])")).toHaveLength(0);
    update({ prices_updated_at: "2026-12-07T20:15:05Z", yes_ask_cents: 60, no_ask_cents: 40 });
    expect(states(container)).toEqual(["open"]);
    expect(container.querySelectorAll("article button:not([disabled])")).toHaveLength(2);
  });

  it("a price change alone doesn't reload the page, but a status or result change does", () => {
    render(<StoryDeck deck={deck(1)} />);
    update({ yes_ask_cents: 61 });
    expect(refresh).not.toHaveBeenCalled();
    update({ status: "paused" });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("refetches the deck when the connection comes back, not on the first connect", () => {
    render(<StoryDeck deck={deck(1)} />);
    act(() => rt.onStatus!("SUBSCRIBED"));
    expect(refresh).not.toHaveBeenCalled();
    act(() => rt.onStatus!("CHANNEL_ERROR"));
    expect(refresh).not.toHaveBeenCalled(); // nothing is faked while down: prices simply age
    act(() => rt.onStatus!("SUBSCRIBED"));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => rt.onStatus!("SUBSCRIBED"));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("an open card turns Locked at tip-off without a refresh", () => {
    vi.useFakeTimers();
    const d = deck(1);
    d.cards[0] = card(1, { lockAt: "2026-12-07T20:01:00Z" }); // 30s after load
    const { container } = render(<StoryDeck deck={d} />);
    expect(states(container)).toEqual(["open"]);
    act(() => { vi.advanceTimersByTime(35_000); });
    expect(states(container)).toEqual(["locked"]);
    expect(container.querySelectorAll("article button:not([disabled])")).toHaveLength(0);
  });

  it("a market's status change asks for one refresh, not one per later price tick", () => {
    render(<StoryDeck deck={deck(1)} />);
    update({ status: "paused" });
    update({ status: "paused", yes_ask_cents: 62 });
    update({ status: "paused", yes_ask_cents: 63 });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("ignores a status it doesn't know instead of showing it as a state", () => {
    render(<StoryDeck deck={deck(1)} />);
    update({ status: "halted", yes_ask_cents: 99 });
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.queryByText("99%")).toBeNull();
  });

  it("opens no channel on an empty deck", () => {
    render(<StoryDeck deck={deck(0)} />);
    expect(rt.channels).toBe(0);
  });
});
