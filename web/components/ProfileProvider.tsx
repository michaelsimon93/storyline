"use client";

import * as React from "react";

// Why (STO-216): the layout already loaded the profile, so screens that only need the name (Leaders) read it here
// instead of asking the server again. That keeps the Leaders tab free of data loads, so switching to it is instant.
const Ctx = React.createContext<string | null>(null);

export function ProfileProvider({ displayName, children }: { displayName: string; children: React.ReactNode }) {
  return <Ctx.Provider value={displayName}>{children}</Ctx.Provider>;
}

/** The signed-in user's display name, or null outside the app layout. */
export function useDisplayName(): string | null {
  return React.useContext(Ctx);
}
