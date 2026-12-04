import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

describe("Button", () => {
  it("a disabled button is actually disabled, not just styled", async () => {
    render(<Button disabled>Go</Button>);
    expect(screen.getByRole("button", { name: "Go" })).toBeDisabled();
  });

  it("YES/NO pick buttons expose their picked state", () => {
    render(<Button variant="yes" aria-pressed>YES</Button>);
    expect(screen.getByRole("button", { name: "YES" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Dialog", () => {
  function setup() {
    render(
      <>
        <button>Outside</button>
      <Dialog>
        <DialogTrigger asChild><Button>Open</Button></DialogTrigger>
        <DialogContent>
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Body</DialogDescription>
          <Button>Inside</Button>
        </DialogContent>
      </Dialog>
      </>,
    );
  }

  it("traps focus: Tab never leaves the dialog", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 5; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    // Tab alone can't prove a trap (Radix loops Tab even when non-modal); moving focus outside must be undone.
    act(() => screen.getByRole("button", { name: "Outside", hidden: true }).focus());
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole("button", { name: "Open" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("has a 44px-class close button with a label", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("button", { name: "Close" })).toHaveClass("size-11");
  });
});

describe("ToggleGroup", () => {
  it("selecting a segment marks it on", async () => {
    const user = userEvent.setup();
    render(
      <ToggleGroup type="single" defaultValue="a" aria-label="Range">
        <ToggleGroupItem value="a">A</ToggleGroupItem>
        <ToggleGroupItem value="b">B</ToggleGroupItem>
      </ToggleGroup>,
    );
    await user.click(screen.getByRole("radio", { name: "B" }));
    expect(screen.getByRole("radio", { name: "B" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "A" })).not.toBeChecked();
  });
});

describe("Drawer", () => {
  function setup() {
    render(
      <>
        <button>Outside</button>
      <Drawer>
        <DrawerTrigger asChild><Button>Open sheet</Button></DrawerTrigger>
        <DrawerContent>
          <DrawerTitle>Sheet</DrawerTitle>
          <DrawerDescription>Body</DrawerDescription>
          <Button>Inside</Button>
        </DrawerContent>
      </Drawer>
      </>,
    );
  }

  it("traps focus: Tab never leaves the drawer", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 5; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
    // Tab alone can't prove a trap (Radix loops Tab even when non-modal); moving focus outside must be undone.
    act(() => screen.getByRole("button", { name: "Outside", hidden: true }).focus());
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole("button", { name: "Open sheet" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    // vaul keeps the sheet mounted until its close animation ends, which jsdom never fires.
    await waitFor(() => expect(screen.getByRole("dialog", { hidden: true })).toHaveAttribute("data-state", "closed"));
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});
