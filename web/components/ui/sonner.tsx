"use client";

import * as React from "react";
import { Toaster as Sonner } from "sonner";

// Why: duration comes from --toast-duration so the token file stays the one place for it (design.md §2 Motion).
// Sonner's live region announces politely (design.md §7).
export function Toaster() {
  const [duration, setDuration] = React.useState(2600);
  React.useEffect(() => {
    const ms = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--toast-duration"), 10);
    if (ms > 0) setDuration(ms);
  }, []);
  return (
    <Sonner
      theme="dark"
      duration={duration}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-center gap-3 rounded-tile border border-border bg-surface-2 px-4 py-3 text-[15px] font-semibold text-text shadow-modal",
        },
      }}
    />
  );
}

export { toast } from "sonner";
