"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "@/components/ui/carousel";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b border-border-subtle py-6">
      <h2 className="text-xs font-semibold tracking-[0.1em] text-text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

const SWATCHES = [
  "bg", "surface", "surface-2", "surface-raised", "border", "border-subtle", "divider-idle",
  "text", "text-2", "text-3", "text-muted", "text-disabled",
  "yes", "yes-soft", "yes-border", "yes-text", "no", "no-soft", "no-border", "no-text",
  "reward", "reward-light", "reward-ink", "reward-soft", "reward-border", "reward-deep",
  "win", "loss", "void", "error", "glass-bg", "glass-border", "scrim",
] as const;

export function Catalog() {
  const [picked, setPicked] = React.useState<"yes" | "no" | null>("yes");
  const [email, setEmail] = React.useState("");
  const invalid = email !== "" && !email.includes("@");

  return (
    <div className="pb-16">
      <h1 className="pt-6 text-[26px] font-extrabold tracking-[-0.02em]">Components</h1>
      <p className="text-[15px] text-text-3">Every building block in every state. Dev only.</p>

      <Section title="Color tokens">
        <div className="grid grid-cols-4 gap-2">
          {SWATCHES.map((name) => (
            <div key={name} className="flex flex-col gap-1">
              <div className="h-11 rounded-control border border-border" style={{ background: `var(--${name})` }} />
              <span className="text-[11px] text-text-muted">{name}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Glass, scrim and sheen">
        <div className="relative h-24 overflow-hidden rounded-tile bg-surface-raised">
          <div className="sheen absolute inset-0" />
          <div className="glass absolute inset-x-4 bottom-3 grid h-11 place-items-center rounded-tile text-[13px]">Glass</div>
        </div>
        <div className="grid h-12 place-items-center rounded-tile bg-scrim text-[13px] text-text-3">Scrim over --bg</div>
      </Section>

      <Section title="Type">
        <p className="font-display text-[44px] leading-none font-extrabold uppercase">Barlow 44</p>
        <p className="font-display text-[24px] font-extrabold">48%</p>
        <p className="text-[26px] font-extrabold tracking-[-0.02em]">Inter title, sentence case</p>
        <p className="text-[15px]">Inter body 15. Supporting copy lives here.</p>
        <p className="text-[11px] text-text-muted">Inter 11, the smallest allowed.</p>
      </Section>

      <Section title="Button: primary, secondary, ghost, reward">
        <div className="flex flex-wrap gap-3">
          <Button>Primary</Button>
          <Button disabled>Disabled</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="secondary" disabled>Disabled</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="reward">Collect $10</Button>
          <Button variant="reward" disabled>Collect $10</Button>
          <Button variant="ghost" disabled>Ghost</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button shape="control">Control corners</Button>
          <Button variant="secondary" size="icon" aria-label="Icon only">+</Button>
          <Button variant="secondary" size="icon" aria-label="Icon only, disabled" disabled>+</Button>
        </div>
      </Section>

      <Section title="Button: YES / NO (resting, picked, disabled)">
        <div className="flex gap-3">
          <Button variant="yes" shape="control" className="flex-1" aria-pressed={picked === "yes"} onClick={() => setPicked("yes")}>
            {picked === "yes" ? "✓ YES" : "YES"}
          </Button>
          <Button variant="no" shape="control" className="flex-1" aria-pressed={picked === "no"} onClick={() => setPicked("no")}>
            {picked === "no" ? "✓ NO" : "NO"}
          </Button>
        </div>
        <div className="flex gap-3">
          <Button variant="yes" shape="control" className="flex-1" disabled>YES</Button>
          <Button variant="no" shape="control" className="flex-1" disabled>NO</Button>
        </div>
        <div className="flex gap-3">
          <Button variant="yes" shape="control" className="flex-1" aria-pressed disabled>✓ YES</Button>
          <Button variant="no" shape="control" className="flex-1" aria-pressed disabled>✓ NO</Button>
        </div>
      </Section>

      <Section title="Input + Label: resting, error, disabled">
        <div className="flex flex-col gap-2">
          <Label htmlFor="dev-name">Display name</Label>
          <Input id="dev-name" placeholder="Pick a name" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="dev-email">Email (type without @ for the error)</Label>
          <Input id="dev-email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={invalid} aria-describedby="dev-email-err" />
          <p id="dev-email-err" aria-live="polite" className="min-h-4 text-[13px] text-error">
            {invalid ? "That doesn't look like an email." : ""}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="dev-long">Long value</Label>
          <Input id="dev-long" defaultValue="A very long display name that keeps going past the edge of the field" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="dev-off">Disabled</Label>
          <Input id="dev-off" value="Can't edit" disabled readOnly />
        </div>
      </Section>

      <Section title="Toggle group">
        <ToggleGroup type="single" defaultValue="today" aria-label="Range">
          <ToggleGroupItem value="today">Today</ToggleGroupItem>
          <ToggleGroupItem value="week">Week</ToggleGroupItem>
          <ToggleGroupItem value="all">All</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="single" defaultValue="a" aria-label="Disabled" disabled>
          <ToggleGroupItem value="a">On</ToggleGroupItem>
          <ToggleGroupItem value="b">Off</ToggleGroupItem>
        </ToggleGroup>
      </Section>

      <Section title="Dialog and Drawer">
        <div className="flex gap-3">
          <Dialog>
            <DialogTrigger asChild><Button variant="secondary">Open dialog</Button></DialogTrigger>
            <DialogContent>
              <DialogTitle>Collect your $10</DialogTitle>
              <DialogDescription>Focus is trapped here. Escape closes it and focus returns to the button.</DialogDescription>
              <Button onClick={() => toast("+$10 added")}>Collect</Button>
            </DialogContent>
          </Dialog>
          <Drawer>
            <DrawerTrigger asChild><Button variant="secondary">Open drawer</Button></DrawerTrigger>
            <DrawerContent>
              <DrawerTitle>Edit name</DrawerTitle>
              <DrawerDescription>A glass sheet over a scrim.</DrawerDescription>
              <Input aria-label="Name" placeholder="Name" />
              <DrawerClose asChild><Button>Save</Button></DrawerClose>
            </DrawerContent>
          </Drawer>
        </div>
      </Section>

      <Section title="Toast">
        <div className="flex gap-3">
          <Button variant="secondary" onClick={() => toast("+$10 added")}>Show toast</Button>
        </div>
      </Section>

      <Section title="Carousel">
        <Carousel aria-label="Sample slides">
          <CarouselContent>
            {[1, 2, 3].map((n) => (
              <CarouselItem key={n}>
                <div className="grid h-40 place-items-center rounded-card bg-surface shadow-card">
                  <span className="font-display text-[44px] font-extrabold">{n}</span>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          <div className="mt-3 flex justify-between">
            <CarouselPrevious />
            <CarouselNext />
          </div>
        </Carousel>
      </Section>
    </div>
  );
}
