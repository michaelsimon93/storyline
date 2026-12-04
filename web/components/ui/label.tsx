import * as React from "react";
import { Label as LabelPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

// Labels are 11-12px Inter, uppercase, 0.08-0.12em tracking (design.md §2 Type).
export function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      className={cn("text-xs font-semibold tracking-[0.1em] text-text-muted uppercase", className)}
      {...props}
    />
  );
}
