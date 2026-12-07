import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/components/AppHeader";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));
const onRename = vi.fn();

describe("AppHeader", () => {
  beforeEach(() => { pathname.value = "/"; });

  it("puts the Storylines title and the chip in one row, and the chip shows the full name over the balance", () => {
    render(<AppHeader name="GlassRockets" balanceCents={1250} onRename={onRename} />);
    const header = screen.getByRole("banner");
    expect(header).toContainElement(screen.getByRole("heading", { name: "Storylines" }));
    const chip = screen.getByRole("button", { name: /GlassRockets, balance/ });
    expect(header).toContainElement(chip);
    expect(chip.children).toHaveLength(2); // name and balance, two lines
    expect(chip).toHaveTextContent("GlassRockets");
    expect(chip.firstElementChild).not.toHaveTextContent("…"); // never cut to "GlassRock…"
  });

  it("shows no title on the other tabs, which title themselves", () => {
    pathname.value = "/picks";
    render(<AppHeader name="A" balanceCents={0} onRename={onRename} />);
    expect(screen.queryByRole("heading", { name: "Storylines" })).toBeNull();
  });
});
