import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TabBar, TabBarView } from "@/components/TabBar";
import { TAB_ICONS, isActiveTab, screenTitle } from "@/lib/tabs";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

describe("TabBar", () => {
  beforeEach(() => {
    pathname.value = "/";
  });

  it("shows the three tabs in order, each linking to its route", () => {
    render(<TabBar />);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Stories", "Picks", "Leaders"]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/", "/picks", "/leaderboard"]);
  });

  it("gives every tab an icon, so the pill is not text alone", () => {
    const { container } = render(<TabBar />);
    expect(container.querySelectorAll("a svg[aria-hidden='true']")).toHaveLength(3);
  });

  it("draws the Picks tab with the shared receipt icon (STO-226)", () => {
    render(<TabBar />);
    const paths = [...screen.getByRole("link", { name: "Picks" }).querySelectorAll("path")].map((p) => p.getAttribute("d"));
    expect(paths).toEqual([...TAB_ICONS["/picks"]]);
  });

  it("marks only the current tab", () => {
    pathname.value = "/picks";
    render(<TabBar />);
    expect(screen.getByRole("link", { name: "Picks" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Stories" })).not.toHaveAttribute("aria-current");
  });
});

describe("TabBarView lens (STO-230)", () => {
  it.each([
    ["/", 0],
    ["/picks", 1],
    ["/leaderboard", 2],
  ])("slides the lens under the current tab (%s)", (path, index) => {
    const { getByTestId } = render(<TabBarView pathname={path} />);
    expect(getByTestId("tab-lens").style.transform).toBe(`translateX(calc(${index} * (100% + var(--tab-gap))))`);
  });

  it("draws no lens off the tabs, so no tab looks current", () => {
    const { queryByTestId } = render(<TabBarView pathname="/dev/components" />);
    expect(queryByTestId("tab-lens")).toBeNull();
  });
});

describe("isActiveTab", () => {
  it("matches Stories only on the root, not every path", () => {
    expect(isActiveTab("/", "/")).toBe(true);
    expect(isActiveTab("/picks", "/")).toBe(false);
    expect(isActiveTab("/listing", "/")).toBe(false);
    expect(isActiveTab("/leaderboard/x", "/leaderboard")).toBe(true);
  });
});

describe("screenTitle", () => {
  it("titles each tab and its sub-routes, and nothing off the tabs", () => {
    expect(screenTitle("/")).toBe("Storylines");
    expect(screenTitle("/picks")).toBe("My picks");
    expect(screenTitle("/picks/x")).toBe("My picks");
    expect(screenTitle("/leaderboard")).toBe("Leaderboard");
    expect(screenTitle("/dev/components")).toBeNull();
  });
});
