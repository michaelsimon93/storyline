import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import LeaderboardPage from "@/app/(app)/leaderboard/page";
import ListPage from "@/app/(app)/list/page";

it.each([
  ["List", ListPage],
  ["Leaderboard", LeaderboardPage],
])("%s tab shows its own coming-soon line", (title, Page) => {
  render(<Page />);
  expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  expect(screen.getByText(`${title} coming soon`)).toBeInTheDocument();
});
