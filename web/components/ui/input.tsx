import * as React from "react";
import { cn } from "@/lib/utils";

// Why: 17px so iOS doesn't zoom on focus (design.md §2 Type). Errors set aria-invalid; the message
// itself lives in a polite live region next to the input (design.md §7).
export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "min-h-11 w-full rounded-control border border-border bg-surface-2 px-4 py-3 text-[17px] text-text placeholder:text-text-muted",
        "aria-invalid:border-error disabled:cursor-not-allowed disabled:text-text-disabled",
        className,
      )}
      {...props}
    />
  );
}
