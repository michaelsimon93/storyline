import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const loadProfile = vi.hoisted(() => vi.fn());
const loadDeck = vi.hoisted(() => vi.fn());
vi.mock("@/lib/load-profile", () => ({ loadProfile }));
vi.mock("@/lib/load-deck", () => ({ loadDeck }));
vi.mock("@/components/storyline/StoryDeck", () => ({ StoryDeck: () => <div data-testid="deck" /> }));

import CardsPage from "@/app/(app)/page";

beforeEach(() => {
  loadProfile.mockReset();
  loadDeck.mockReset();
});

describe("CardsPage", () => {
  it("does not load cards for someone who has no profile yet, so a failing query can't hide the name screen", async () => {
    loadProfile.mockResolvedValue(null);
    loadDeck.mockRejectedValue(new Error("teams: boom"));
    const page = await CardsPage();
    expect(page).toBeNull(); // nothing of its own: the layout's name screen is all that shows
    expect(loadDeck).not.toHaveBeenCalled();
  });

  it("shows the empty-slate line when there are no cards, and the deck when there are", async () => {
    loadProfile.mockResolvedValue({ displayName: "x", balanceCents: 0 });
    loadDeck.mockResolvedValue({ day: "d", stakeCents: 500, picksToday: 0, ifAllHitCents: 0, cards: [] });
    const empty = render(await CardsPage());
    expect(empty.getByText(/storylines are on the way/i)).toBeInTheDocument();
    empty.unmount();
    loadDeck.mockResolvedValue({ day: "d", stakeCents: 500, picksToday: 0, ifAllHitCents: 0, cards: [{ id: "c" }] });
    const full = render(await CardsPage());
    expect(full.getByTestId("deck")).toBeInTheDocument();
  });
});
