import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import LeaderboardPage from "@/app/(app)/leaderboard/page";
import { screenTitle } from "@/lib/tabs";

it.each([
  ["/leaderboard", LeaderboardPage],
])("%s shows a coming-soon line that matches the header title", (path, Page) => {
  const title = screenTitle(path);
  render(<Page />);
  expect(screen.queryByRole("heading")).toBeNull(); // the header owns the title (STO-172)
  expect(screen.getByText(`${title} coming soon`)).toBeInTheDocument();
});
