import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// Why: --text on filled --yes is 3.64:1 and on --no 4.03:1 (design.md §7), so those fills use 19px bold
// (large text, 3:1 needed). Pick buttons stay 19px when pressed so the label doesn't reflow. Gold is reserved for the claim and the end card (design.md §2).
export const buttonVariants = cva(
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 whitespace-nowrap font-bold transition-[background-color,opacity] duration-(--motion-fast) ease-standard disabled:bg-surface-2 disabled:text-text-disabled disabled:cursor-not-allowed [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-yes text-text text-[19px] hover:opacity-90 active:opacity-80",
        secondary: "bg-surface-2 text-text border border-border text-[15px] hover:bg-surface-raised",
        ghost: "bg-transparent text-text-3 text-[15px] hover:bg-surface-2",
        yes: "bg-yes-soft text-yes-text border border-yes-border text-[19px] hover:bg-yes-border aria-pressed:bg-yes aria-pressed:text-text aria-pressed:border-yes",
        no: "bg-no-soft text-no-text border border-no-border text-[19px] hover:bg-no-border aria-pressed:bg-no aria-pressed:text-text aria-pressed:border-no",
        reward: "bg-reward text-reward-ink text-[17px] hover:bg-reward-light",
      },
      size: {
        default: "px-6 py-3",
        sm: "px-4 py-2",
        icon: "size-11",
      },
      shape: {
        pill: "rounded-pill",
        control: "rounded-control",
      },
    },
    defaultVariants: { variant: "primary", size: "default", shape: "pill" },
  },
);

export interface ButtonProps
  extends React.ComponentProps<"button">,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, shape, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size, shape }), className)} {...props} />;
}
