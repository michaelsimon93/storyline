import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const loadProfile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/load-profile", () => ({ loadProfile }));

import LeaderboardPage from "@/app/(app)/leaderboard/page";
import { screenTitle } from "@/lib/tabs";

beforeEach(() => loadProfile.mockReset());

it("shows the coming-soon headline under the header's title, with the user's name and a way back to Stories", async () => {
  loadProfile.mockResolvedValue({ displayName: "SwishFan482", balanceCents: 10000, createdAt: "2026-11-14T00:00:00Z" });
  render(await LeaderboardPage());
  // The header owns the <h1> (STO-172); the headline is the §5 fixed string "[Feature] is coming soon".
  expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  expect(screen.getByRole("heading", { level: 2, name: `${screenTitle("/leaderboard")} is coming soon` })).toBeInTheDocument();
  expect(screen.getByText(/^Coming soon, and SwishFan482 will be on it\./)).toBeInTheDocument();
  // Gold is reserved (design.md §2): the trophy may use it, the button must not (it stays the primary --yes CTA).
  expect(screen.getByRole("link", { name: "Open today's stories" }).className).not.toMatch(/reward/);
  expect(screen.getByRole("link", { name: "Open today's stories" })).toHaveAttribute("href", "/");
});

it("renders nothing for someone without a profile, so the layout's name screen is all that shows", async () => {
  loadProfile.mockResolvedValue(null);
  expect(await LeaderboardPage()).toBeNull();
});
