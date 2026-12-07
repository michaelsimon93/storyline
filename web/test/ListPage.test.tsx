import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const loadProfile = vi.hoisted(() => vi.fn());
const loadDeck = vi.hoisted(() => vi.fn());
vi.mock("@/lib/load-profile", () => ({ loadProfile }));
vi.mock("@/lib/load-deck", () => ({ loadDeck }));

import ListPage from "@/app/(app)/list/page";

beforeEach(() => {
  loadProfile.mockReset();
  loadDeck.mockReset();
});

describe("ListPage", () => {
  it("keeps the Cards | List row with List current, so you can switch back, and says it's coming soon", async () => {
    loadProfile.mockResolvedValue({ displayName: "x", balanceCents: 0 });
    loadDeck.mockResolvedValue({ picksToday: 2, cards: [{}, {}, {}] });
    render(await ListPage());
    expect(screen.getByRole("link", { name: "List" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Cards" })).toHaveAttribute("href", "/");
    expect(screen.getByText("2 of 3 picked")).toBeInTheDocument();
    expect(screen.getByText("List coming soon")).toBeInTheDocument();
  });

  it("loads nothing for someone who has no profile yet", async () => {
    loadProfile.mockResolvedValue(null);
    expect(await ListPage()).toBeNull();
    expect(loadDeck).not.toHaveBeenCalled();
  });
});
