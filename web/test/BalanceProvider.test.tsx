import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BalanceProvider, useBalance } from "@/components/BalanceProvider";

let api: ReturnType<typeof useBalance>;
function Probe() { api = useBalance(); return <output>{api!.balanceCents}</output>; }
const mount = (cents: number) => render(<BalanceProvider serverCents={cents}><Probe /></BalanceProvider>);

describe("BalanceProvider", () => {
  it("a pick lowers the balance at once, and a new server value replaces the local one", () => {
    const { rerender } = mount(2000);
    act(() => api!.adjust(-500));
    expect(screen.getByRole("status")).toHaveTextContent("1500");
    rerender(<BalanceProvider serverCents={1500}><Probe /></BalanceProvider>); // refresh landed: same truth
    expect(screen.getByRole("status")).toHaveTextContent("1500");
    rerender(<BalanceProvider serverCents={3000}><Probe /></BalanceProvider>); // a claim, say
    expect(screen.getByRole("status")).toHaveTextContent("3000");
  });
  it("capAt only ever lowers", () => {
    mount(200);
    act(() => api!.capAt(499));
    expect(screen.getByRole("status")).toHaveTextContent("200");
  });
});
