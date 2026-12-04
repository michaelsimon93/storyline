import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import LeaderboardPage from "@/app/leaderboard/page";
import ListPage from "@/app/list/page";

it.each([
  ["List", ListPage],
  ["Leaderboard", LeaderboardPage],
])("%s tab shows Coming soon", (title, Page) => {
  render(<Page />);
  expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
  expect(screen.getByText("Coming soon")).toBeInTheDocument();
});
