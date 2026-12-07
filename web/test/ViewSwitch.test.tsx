import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ViewSwitch } from "@/components/storyline/ViewSwitch";

describe("ViewSwitch", () => {
  it("marks Cards as current, sends List to the coming-soon screen, and shows the pick count", () => {
    render(<ViewSwitch picked={3} total={10} />);
    expect(screen.getByRole("link", { name: "Cards" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "List" })).toHaveAttribute("href", "/list");
    expect(screen.getByText("3 of 10 picked")).toBeInTheDocument();
  });

  it("marks List as current instead when on the List view", () => {
    render(<ViewSwitch current="list" picked={0} total={10} />);
    expect(screen.getByRole("link", { name: "List" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Cards" })).not.toHaveAttribute("aria-current");
  });
});
