import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import LeaderboardPage from "@/app/(app)/leaderboard/page";

it.each([
  ["Leaderboard", LeaderboardPage],
])("%s tab shows its own coming-soon line", (title, Page) => {
  render(<Page />);
  expect(screen.queryByRole("heading")).toBeNull(); // the header owns the title (STO-172)
  expect(screen.getByText(`${title} coming soon`)).toBeInTheDocument();
});
