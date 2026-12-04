import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TabBar } from "@/components/TabBar";
import { isActiveTab } from "@/lib/tabs";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

describe("TabBar", () => {
  it("shows the four tabs in order, each linking to its route", () => {
    render(<TabBar />);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Cards", "My Picks", "List", "Leaderboard"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/picks", "/list", "/leaderboard"]);
  });

  it("marks only the current tab", () => {
    pathname.value = "/picks";
    render(<TabBar />);
    expect(screen.getByRole("link", { name: "My Picks" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Cards" })).not.toHaveAttribute("aria-current");
  });
});

describe("isActiveTab", () => {
  it("matches Cards only on the root, not every path", () => {
    expect(isActiveTab("/", "/")).toBe(true);
    expect(isActiveTab("/picks", "/")).toBe(false);
    expect(isActiveTab("/list/x", "/list")).toBe(true);
    expect(isActiveTab("/listing", "/list")).toBe(false);
  });
});
