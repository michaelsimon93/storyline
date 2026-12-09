import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ProfileProvider } from "@/components/ProfileProvider";
import LeaderboardPage from "@/app/(app)/leaderboard/page";
import { screenTitle } from "@/lib/tabs";

it("shows the coming-soon headline under the header's title, with the user's name and a way back to Stories", () => {
  // The name comes from the layout's profile (STO-216), so the page itself loads nothing.
  render(
    <ProfileProvider displayName="SwishFan482">
      <LeaderboardPage />
    </ProfileProvider>,
  );
  // The header owns the <h1> (STO-172); the headline is the §5 fixed string "[Feature] coming soon".
  expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
  expect(screen.getByRole("heading", { level: 2, name: `${screenTitle("/leaderboard")} coming soon` })).toBeInTheDocument();
  expect(screen.getByText(/^Don't worry, SwishFan482 will be on it\./)).toBeInTheDocument();
  // Gold is reserved (design.md §2): the trophy may use it, the button must not (it stays the primary --yes CTA).
  expect(screen.getByRole("link", { name: "Open today's stories" }).className).not.toMatch(/reward/);
  expect(screen.getByRole("link", { name: "Open today's stories" })).toHaveAttribute("href", "/");
});

it("renders nothing outside the app layout, so the name screen is all that shows", () => {
  const { container } = render(<LeaderboardPage />);
  expect(container).toBeEmptyDOMElement();
});
