"use client";

import * as React from "react";

// Why: the balance chip lives in the layout and the pick happens in the deck, so they share it here (STO-17).
// The server value is the truth: when a refresh brings a new one, it replaces whatever we patched locally.
// Between the two, a pick lowers the balance at once from the row place_pick returned, so the chip and the
// Out of funds rule don't wait for a round trip.
interface Balance { balanceCents: number; adjust: (deltaCents: number) => void; capAt: (maxCents: number) => void }
const Ctx = React.createContext<Balance | null>(null);

export function BalanceProvider({ serverCents, children }: { serverCents: number; children: React.ReactNode }) {
  const [cents, setCents] = React.useState(serverCents);
  const [seen, setSeen] = React.useState(serverCents);
  if (seen !== serverCents) {
    setSeen(serverCents);
    setCents(serverCents);
  }
  const value = React.useMemo<Balance>(
    () => ({
      balanceCents: cents,
      adjust: (d) => setCents((c) => c + d),
      capAt: (max) => setCents((c) => Math.min(c, max)),
    }),
    [cents],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The live balance, or null outside a provider (the header then shows its server value). */
export function useBalance(): Balance | null {
  return React.useContext(Ctx);
}
