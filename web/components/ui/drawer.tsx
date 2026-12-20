"use client";

import * as React from "react";
import { Drawer as DrawerPrimitive } from "vaul";
import { cn } from "@/lib/utils";

// Why: the bottom sheet is a glass surface with --radius-sheet top corners (design.md §2 Glass).
// vaul is built on Radix Dialog, so it traps focus and closes on Escape too.
// noBodyStyles (STO-259): on iOS, vaul pins <body> with position: fixed on open "to force Safari toolbar to show".
// When the toolbar was collapsed, it then expanded over the sheet's bottom and hid the pick sheet's last line.
// Page scroll stays locked: vaul's own usePreventScroll handles iOS and doesn't depend on noBodyStyles.
export function Drawer(props: React.ComponentProps<typeof DrawerPrimitive.Root>) {
  return <DrawerPrimitive.Root noBodyStyles {...props} />;
}
export const DrawerTrigger = DrawerPrimitive.Trigger;
export const DrawerClose = DrawerPrimitive.Close;

export function DrawerContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Content>) {
  return (
    <DrawerPrimitive.Portal>
      <DrawerPrimitive.Overlay className="fixed inset-0 z-50 bg-scrim" />
      <DrawerPrimitive.Content
        className={cn(
          "glass fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-md flex-col gap-3 rounded-t-sheet border-b-0 p-6 pb-[max(24px,env(safe-area-inset-bottom))]",
          className,
        )}
        {...props}
      >
        <div aria-hidden="true" className="mx-auto h-1 w-10 rounded-pill bg-divider-idle" />
        {children}
      </DrawerPrimitive.Content>
    </DrawerPrimitive.Portal>
  );
}

export function DrawerTitle({ className, ...props }: React.ComponentProps<typeof DrawerPrimitive.Title>) {
  return (
    <DrawerPrimitive.Title
      className={cn("text-[26px] leading-tight font-extrabold tracking-[-0.02em] text-text", className)}
      {...props}
    />
  );
}

export function DrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Description>) {
  return <DrawerPrimitive.Description className={cn("text-[15px] text-text-3", className)} {...props} />;
}
