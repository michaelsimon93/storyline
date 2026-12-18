import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppHeader } from "@/components/AppHeader";
import { BalanceProvider } from "@/components/BalanceProvider";
import { ClaimProvider, useClaim } from "@/components/ClaimProvider";
import { mapClaimError, type ClaimStatus } from "@/lib/claim";

const nav = vi.hoisted(() => ({ path: "/", refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useRouter: () => ({ refresh: nav.refresh }) }));
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({ rpc }) }));
const toast = vi.hoisted(() => vi.fn());
vi.mock("@/components/ui/sonner", () => ({ toast }));

const READY: ClaimStatus = { claimable: true, wheelCents: [500, 1000, 1500, 2500, 5000, 10000], modalShownToday: false };
const pill = () => document.querySelector<HTMLElement>("[data-slot=balance]")!;
const logged = (event: string) => rpc.mock.calls.filter(([n, a]) => n === "log_claim_modal" && a.p_event === event).length;
const pays = (amount_cents: number, balance_cents: number) =>
  rpc.mockImplementation(async (name: string) =>
    name === "claim_daily" ? { data: { amount_cents, balance_cents }, error: null } : { data: null, error: null });

function OutOfFundsButton() {
  const claim = useClaim();
  return claim?.available ? <button onClick={claim.open}>card spin</button> : null;
}
function mount(status: ClaimStatus | null, balance = 2000) {
  return render(
    <BalanceProvider serverCents={balance}>
      <ClaimProvider status={status}>
        <AppHeader name="Tester" balanceCents={balance} />
        <OutOfFundsButton />
      </ClaimProvider>
    </BalanceProvider>,
  );
}

afterEach(() => document.documentElement.style.removeProperty("--motion-roll-hold"));

beforeEach(() => {
  nav.path = "/";
  nav.refresh.mockReset();
  toast.mockReset();
  rpc.mockReset();
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("ClaimProvider: the once-a-day modal", () => {
  it("opens by itself on Stories when the claim is ready and no device has shown it today, and logs that", () => {
    mount(READY);
    expect(screen.getByRole("dialog", { name: "Spin for daily reward" })).toBeInTheDocument();
    expect(logged("claim_modal_shown")).toBe(1);
  });

  it.each([
    ["already shown today on some device", { ...READY, modalShownToday: true }, "/"],
    ["not on Stories", READY, "/picks"],
    ["sign-up day or already claimed", { ...READY, claimable: false }, "/"],
  ])("stays closed when %s", (_why, status, path) => {
    nav.path = path;
    mount(status);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(logged("claim_modal_shown")).toBe(0);
  });

  it("Not now closes it, logs the dismissal, and leaves the glowing pill as the way back in", async () => {
    mount(READY);
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(logged("claim_modal_dismissed")).toBe(1);
    await userEvent.click(screen.getByRole("button", { name: "Balance $20. Your daily spin is ready" }));
    expect(screen.getByRole("dialog", { name: "Spin for daily reward" })).toBeInTheDocument();
    expect(logged("claim_modal_shown")).toBe(1); // reopening from the pill isn't a second automatic showing
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(logged("claim_modal_dismissed")).toBe(1); // ...so its dismissal isn't logged either: the two events pair up
  });
});

describe("ClaimProvider: the balance pill", () => {
  it("is a gold button while the claim is ready, on every tab", () => {
    nav.path = "/leaderboard";
    mount(READY);
    expect(pill().tagName).toBe("BUTTON");
    expect(pill()).toHaveClass("shadow-reward-glow");
    expect(pill()).toHaveClass("animate-reward-pulse"); // the glow breathes (Michael, Dec 9; design.md §2)
    expect(pill()).toHaveClass("motion-reduce:animate-none"); // ...and holds still under reduced motion
  });

  it.each([
    ["not claimable", { ...READY, claimable: false }],
    ["the status couldn't load", null],
  ])("stays a plain, non-interactive pill when %s", (_why, status) => {
    mount(status);
    expect(pill().tagName).toBe("DIV");
    expect(screen.queryByText("card spin")).toBeNull();
  });
});

describe("ClaimProvider: spinning", () => {
  it("pays what the server picked, rolls the balance only after Done, and every entry point goes quiet", async () => {
    pays(2500, 4500);
    document.documentElement.style.setProperty("--motion-roll-hold", "300ms"); // long enough to see the gold pill
    mount(READY);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    expect(screen.getByRole("dialog", { name: "You won $25!" })).toBeInTheDocument();
    expect(pill()).toHaveTextContent("$20"); // the roll waits for Done, so it isn't hidden behind the modal
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByText("card spin")).toBeNull();
    // No toast (it covered the tab bar on iPhone, STO-224): the pill rolls up while still gold, then goes plain...
    expect(toast).not.toHaveBeenCalled();
    expect(pill()).toHaveClass("shadow-reward-glow");
    expect(pill()).not.toHaveClass("animate-reward-pulse");
    expect(pill().querySelector("[data-reel]")).not.toBeNull();
    expect(pill().querySelector(".sr-only")).toHaveTextContent(/^Balance \$45$/);
    await waitFor(() => expect(pill()).not.toHaveClass("shadow-reward-glow"));
    expect(pill()).toHaveTextContent(/^Balance \$45$/);
    // ...and screen readers still hear it once.
    expect(screen.getByRole("status")).toHaveTextContent("$25 added");
    expect(nav.refresh).toHaveBeenCalled();
    expect(rpc.mock.calls.filter(([n]) => n === "claim_daily")).toHaveLength(1);
  });

  it("keeps the result up through a refresh that already says claimed, and doesn't count the win twice", async () => {
    pays(1000, 3000);
    const view = mount(READY);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    view.rerender(
      <BalanceProvider serverCents={3000}>
        <ClaimProvider status={{ ...READY, claimable: false }}>
          <AppHeader name="Tester" balanceCents={3000} />
        </ClaimProvider>
      </BalanceProvider>,
    );
    expect(screen.getByRole("dialog", { name: "You won $10!" })).toBeInTheDocument();
    // The refreshed balance already holds the win, so Done must not add it again.
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(pill()).toHaveTextContent(/^Balance \$30$/));
  });

  it("outside a BalanceProvider, a win still closes and is announced (no balance to roll)", async () => {
    pays(1500, 3500);
    render(
      <ClaimProvider status={READY}>
        <OutOfFundsButton />
      </ClaimProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("status")).toHaveTextContent("$15 added");
    expect(screen.queryByText("card spin")).toBeNull();
    expect(nav.refresh).toHaveBeenCalled();
  });

  it("disables Spin while the request is in flight", async () => {
    let finish!: (v: unknown) => void;
    rpc.mockImplementation((name: string) =>
      name === "claim_daily" ? new Promise((r) => (finish = r)) : Promise.resolve({ data: null, error: null }));
    mount(READY);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    expect(screen.getByRole("button", { name: "Spin" })).toBeDisabled();
    await act(async () => finish({ data: { amount_cents: 500, balance_cents: 2500 }, error: null }));
    expect(rpc.mock.calls.filter(([n]) => n === "claim_daily")).toHaveLength(1);
  });

  it("the Out of funds card opens the spin instead of collecting a fixed amount", async () => {
    pays(500, 800);
    mount({ ...READY, modalShownToday: true }, 300);
    await userEvent.click(screen.getByText("card spin"));
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    await userEvent.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(pill()).toHaveTextContent("$8"));
  });

  it("already collected elsewhere: no money added here, the claim just goes away", async () => {
    rpc.mockImplementation(async (name: string) =>
      name === "claim_daily" ? { data: null, error: { message: "already_claimed" } } : { data: null, error: null });
    mount(READY);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    await waitFor(() => expect(pill().tagName).toBe("DIV"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(pill()).toHaveTextContent("$20");
    expect(toast).not.toHaveBeenCalled();
    expect(nav.refresh).toHaveBeenCalled();
  });

  it("a network failure keeps the claim available and says what to do", async () => {
    rpc.mockImplementation(async (name: string) => {
      if (name === "claim_daily") throw new TypeError("fetch failed");
      return { data: null, error: null };
    });
    mount(READY);
    await userEvent.click(screen.getByRole("button", { name: "Spin" }));
    expect(toast).toHaveBeenCalledWith("Couldn't spin. Check your connection and try again.");
    expect(screen.getByRole("button", { name: "Spin" })).toBeEnabled();
    expect(pill().tagName).toBe("BUTTON");
  });
});

// The messages are exactly what claim_daily raises (supabase/migrations/20261218013000_daily_spin.sql).
describe("mapClaimError", () => {
  it.each([
    ["already_claimed", { kind: "gone" }],
    ["claim_signup_day", { kind: "gone" }],
    ["not_authenticated", { kind: "failed", reason: "session" }],
    ["no_profile", { kind: "failed", reason: "other" }],
    ["anything else", { kind: "failed", reason: "other" }],
  ])("%s", (message, want) => expect(mapClaimError(message)).toEqual(want));
});
