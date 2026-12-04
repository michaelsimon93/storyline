"use client";

import * as React from "react";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

// Why: a segmented control; the selected segment is --surface-raised (design.md §2 Color).
// Selection is also data-state/aria-pressed, never color alone.
export function ToggleGroup({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      className={cn("inline-flex gap-1 rounded-control border border-border bg-surface-2 p-1", className)}
      {...props}
    />
  );
}

export function ToggleGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(
        "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] px-4 text-[15px] font-bold text-text-muted transition-colors duration-(--motion-fast) ease-standard",
        "data-[state=on]:bg-surface-raised data-[state=on]:text-text disabled:text-text-disabled",
        className,
      )}
      {...props}
    />
  );
}
