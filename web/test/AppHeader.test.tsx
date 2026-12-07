import { act, render, screen } from "@testing-library/react";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/components/AppHeader";

const pathname = vi.hoisted(() => ({ value: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));
const onRename = vi.fn();

describe("AppHeader", () => {
  beforeEach(() => { pathname.value = "/"; });

  it("puts the title, the name and a separate balance pill in one row", () => {
    render(<AppHeader name="GlassRockets" balanceCents={1250} onRename={onRename} />);
    const header = screen.getByRole("banner");
    expect(header).toContainElement(screen.getByRole("heading", { name: "Storylines" }));
    const name = screen.getByRole("button", { name: "GlassRockets. Edit name" });
    const balance = screen.getByRole("status", { name: "Balance $12.50" });
    expect(header).toContainElement(name);
    expect(header).toContainElement(balance);
    expect(name).not.toContainElement(balance); // the name is not inside the pill, so it can't stretch it
    expect(balance).toHaveTextContent(/^\$12\.50$/);
    expect(name).toHaveTextContent("GlassRockets"); // never cut to "GlassRock…"
  });

  it("opens the edit-name sheet from the name, not the balance", () => {
    render(<AppHeader name="GlassRockets" balanceCents={1250} onRename={onRename} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => screen.getByRole("status", { name: /Balance/ }).click());
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => screen.getByRole("button", { name: /Edit name/ }).click());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("keeps the title and date on the List view, which is part of Stories", () => {
    pathname.value = "/list";
    render(<AppHeader name="A" balanceCents={0} day="2026-12-07" onRename={onRename} />);
    expect(screen.getByRole("heading", { name: "Storylines" })).toBeInTheDocument();
    expect(screen.getByText("MON, DEC 7")).toBeInTheDocument();
  });

  it("shows no title on the other tabs, which title themselves", () => {
    pathname.value = "/picks";
    render(<AppHeader name="A" balanceCents={0} onRename={onRename} />);
    expect(screen.queryByRole("heading", { name: "Storylines" })).toBeNull();
  });
});

describe("AppHeader date line", () => {
  it("shows the storyline day above the title on Stories, and nothing when it couldn't load", () => {
    pathname.value = "/";
    const { rerender } = render(<AppHeader name="A" balanceCents={0} day="2026-12-07" onRename={onRename} />);
    expect(screen.getByText("MON, DEC 7")).toBeInTheDocument();
    rerender(<AppHeader name="A" balanceCents={0} day={null} onRename={onRename} />);
    expect(screen.queryByText(/DEC/)).toBeNull();
  });
});

describe("AppHeader balance after a pick (STO-17)", () => {
  it("shows the provider's live balance, not the server value it was rendered with", () => {
    let live: ReturnType<typeof useBalance> = null;
    const Grab = () => { live = useBalance(); return null; };
    render(<BalanceProvider serverCents={1250}><Grab /><AppHeader name="GlassRockets" balanceCents={1250} onRename={onRename} /></BalanceProvider>);
    expect(screen.getByRole("status", { name: "Balance $12.50" })).toBeInTheDocument();
    act(() => live!.adjust(-500));
    expect(screen.getByRole("status", { name: "Balance $7.50" })).toBeInTheDocument();
  });
});
