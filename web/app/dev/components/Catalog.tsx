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
import { BalanceChip } from "@/components/storyline/BalanceChip";
import { AvatarButton } from "@/components/storyline/AvatarButton";
import { ClaimModal } from "@/components/storyline/ClaimModal";
import { EmptyState } from "@/components/storyline/EmptyState";
import { EndCard } from "@/components/storyline/EndCard";
import { AppHeader } from "@/components/AppHeader";
import { BalanceProvider } from "@/components/BalanceProvider";
import { ClaimProvider } from "@/components/ClaimProvider";
import { ComingSoon } from "@/components/ComingSoon";
import { ProfileSheet } from "@/components/storyline/ProfileSheet";
import { WelcomeScreen } from "@/components/storyline/WelcomeScreen";
import { Wordmark } from "@/components/storyline/Wordmark";
import { NameField, type NameStatus } from "@/components/storyline/NameField";
import { PayoutLine } from "@/components/storyline/PayoutLine";
import { PickButtons } from "@/components/storyline/PickButtons";
import { PickRow } from "@/components/storyline/PickRow";
import { MyPicks } from "@/components/storyline/MyPicks";
import { StatTile } from "@/components/storyline/StatTile";
import { StatusBadge } from "@/components/storyline/StatusBadge";
import { StoryCard } from "@/components/storyline/StoryCard";
import { Leaderboard } from "@/components/storyline/Leaderboard";
import { ART_CARD, ART_SAMPLES, CARD_SAMPLES, GRAY_HEADSHOT, SAMPLE_BOARDS, SAMPLE_BOARDS_OFF, SAMPLE_MY_PICKS, TEAM_COLORS } from "./sample-data";

const SAMPLE_WHEEL = [500, 1000, 1500, 2500, 5000, 10000];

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

const NAME_SAMPLES: { status: NameStatus; value: string }[] = [
  { status: "valid", value: "hoop_dreams" },
  { status: "too-short", value: "abc" },
  { status: "too-long", value: "a_name_that_is_way_too_long" },
  { status: "invalid-chars", value: "no spaces!" },
  { status: "taken", value: "jordan23" },
  { status: "reserved", value: "admin" },
];

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] text-text-muted">{label}</span>
      {children}
    </div>
  );
}

function StorylineComponents() {
  const [claimOpen, setClaimOpen] = React.useState(false);
  const [rollKey, setRollKey] = React.useState(0);
  const [rolling, setRolling] = React.useState(false);
  const [name, setName] = React.useState("hoop_dreams");
  const row = { playerName: "Jayson Tatum", lineLabel: "25+ PTS", side: "yes", priceCents: 58, stakeCents: 500, teamColor: TEAM_COLORS.BOS.primaryColor, secondaryColor: TEAM_COLORS.BOS.secondaryColor } as const;
  return (
    <>
      <Section title="StoryCard: all 14 states (loading + the 13 in design.md §3, with variants)">
        <div className="-mx-6 flex gap-4 overflow-x-auto px-6 pb-4">
          <Labeled label="loading"><StoryCard state="loading" /></Labeled>
          {CARD_SAMPLES.map((c) => (
            <Labeled key={c.name} label={c.name}><StoryCard {...c.props} /></Labeled>
          ))}
        </div>
      </Section>

      <Section title="StoryCard: art area (headshot, number disc, initials disc, lightest teams)">
        <div className="-mx-6 flex gap-4 overflow-x-auto px-6 pb-4">
          {ART_SAMPLES.map((a) => (
            <Labeled key={a.name} label={a.name}><StoryCard {...ART_CARD} story={a.story} /></Labeled>
          ))}
        </div>
      </Section>

      <Section title="PickButtons: open, picked YES, picked NO, dimmed, disabled, no price">
        <PickButtons yesCents={58} noCents={42} />
        <PickButtons yesCents={58} noCents={42} picked="yes" />
        <PickButtons yesCents={58} noCents={42} picked="no" />
        <PickButtons yesCents={58} noCents={42} mode="dimmed" />
        <PickButtons yesCents={58} noCents={42} mode="disabled" />
        <PickButtons yesCents={null} noCents={null} mode="disabled" />
      </Section>

      <Section title="PayoutLine: before a pick, after a pick, low balance">
        <PayoutLine variant="before" stakeCents={500} yesCents={58} noCents={42} />
        <PayoutLine variant="after" side="yes" priceCents={58} stakeCents={500} />
        <PayoutLine variant="after" side="no" priceCents={42} stakeCents={500} />
        <PayoutLine variant="low-balance" balanceCents={320} claimAvailable={false} />
      </Section>

      <Section title="StatusBadge">
        <div className="flex flex-wrap gap-2 rounded-tile bg-surface p-3">
          <StatusBadge kind="live" label="Q3" />
          <StatusBadge kind="final" />
          <StatusBadge kind="locked" />
          <StatusBadge kind="ruled-out" />
          <StatusBadge kind="paused" />
          <StatusBadge kind="void" />
        </div>
      </Section>

      <Section title="PickRow: live, upcoming, result pending, won, lost, ruled out (pending, refunded), didn't play; NO side, headshot, Spurs' fainter glow (STO-213)">
        <ul className="flex flex-col gap-2">
          <PickRow {...row} kind="upcoming" timeLabel="7:30 PM" side="no" priceCents={44} headshotUrl={GRAY_HEADSHOT} />
          <PickRow {...row} kind="won" playerName="Victor Wembanyama" teamColor={TEAM_COLORS.SAS.primaryColor} secondaryColor={TEAM_COLORS.SAS.secondaryColor} />
          <PickRow {...row} kind="live" timeLabel="Q3" liveStat="18 PTS so far" />
          <PickRow {...row} kind="upcoming" timeLabel="7:30 PM" />
          <PickRow {...row} kind="result-pending" />
          <PickRow {...row} kind="won" />
          <PickRow {...row} kind="lost" />
          <PickRow {...row} kind="ruled-out" />
          <PickRow {...row} kind="ruled-out" refunded />
          <PickRow {...row} kind="didnt-play" />
        </ul>
      </Section>

      <Section title="BalanceChip, AvatarButton and StatTile">
        <div className="flex flex-wrap gap-3">
          <BalanceChip balanceCents={10000} />
          <AvatarButton name="hoop_dreams_hoop_dre" />
          <BalanceChip balanceCents={320} />
          <BalanceChip balanceCents={8000} onClaim={() => setClaimOpen(true)} />
          <BalanceChip key={rollKey} balanceCents={12183} rollFromCents={rolling ? 11183 : undefined} onRollEnd={() => setRolling(false)} />
          <Button variant="secondary" onClick={() => { setRollKey((k) => k + 1); setRolling(true); }}>Roll after claim</Button>
        </div>
        <div className="flex gap-3">
          <StatTile label="Record" value="4-2" />
          <StatTile label="Net total" value="Won $3.62" tone="win" />
          <StatTile label="Net total" value="Lost $5.00" tone="loss" />
        </div>
      </Section>

      <Section title="MyPicks: stats, every pick cell status, and empty (STO-19, STO-213, STO-215). Tap a pick to open its sheet (STO-251).">
        <MyPicks data={SAMPLE_MY_PICKS} />
        <MyPicks data={{ ...SAMPLE_MY_PICKS, picks: [], cards: [] }} />
      </Section>

      <Section title="EmptyState: waiting, running late, no games, Christmas Eve">
        <EmptyState variant="waiting" slateLine="9 games tonight · first game 7:00 PM" />
        <EmptyState variant="waiting" />
        <EmptyState variant="running-late" />
        <EmptyState variant="no-games" />
        <EmptyState variant="christmas-eve" />
      </Section>

      <Section title="Leaderboard: ranked, not ranked yet, empty (STO-236; Wins and Volume tabs STO-267)">
        {/* translateZ makes each frame the pinned row's containing block, so it sits at the frame's bottom, not the page's. */}
        {[SAMPLE_BOARDS, SAMPLE_BOARDS_OFF, { return: [], wins: [], volume: [] }].map((boards, i) => (
          <div key={i} className="relative h-[700px] overflow-y-auto rounded-tile border border-border-subtle px-6 [transform:translateZ(0)]">
            <Leaderboard boards={boards} name="SwishFan482" />
          </div>
        ))}
      </Section>

      <Section title="ComingSoon: the shared coming-soon frame (no screen uses it since STO-267)">
        <ComingSoon title="Feature" line="A short line on what is coming and when." />
      </Section>

      <Section title="EndCard: some unseen, all seen">
        <div className="-mx-6 flex gap-4 overflow-x-auto px-6 pb-4">
          <EndCard variant="some-unseen" total={10} unseenCount={5} shortcuts={[{ id: "a", name: "Jayson Tatum", line: "25+ PTS", position: 2 }, { id: "b", name: "Shai Gilgeous-Alexander", line: "30+ PTS", position: 4 }, { id: "c", name: "Nikola Jokic", line: "12+ REB", position: 7 }]} />
          <EndCard variant="all-seen" total={10} picksToday={4} ifAllHitCents={4120} />
        </div>
      </Section>

      <Section title="ClaimModal: the daily spin (STO-248). Lands on a random wheel amount here; the app asks claim_daily().">
        <div><Button variant="secondary" onClick={() => setClaimOpen(true)}>Open claim modal</Button></div>
        <ClaimModal
          open={claimOpen}
          onOpenChange={setClaimOpen}
          wheelCents={SAMPLE_WHEEL}
          onSpin={async () => SAMPLE_WHEEL[Math.floor(Math.random() * SAMPLE_WHEEL.length)]}
          onDone={() => { setClaimOpen(false); setRollKey((k) => k + 1); setRolling(true); }}
          onDismiss={() => setClaimOpen(false)}
        />
      </Section>

      <Section title="NameField: valid, too short, too long, invalid characters, taken, reserved">
        <NameField id="dev-name-live" value={name} onChange={setName} status="valid" onShuffle={() => setName("buzzer_beater")} />
        {NAME_SAMPLES.map((n) => (
          <NameField key={n.status} id={`dev-name-${n.status}`} value={n.value} status={n.status} />
        ))}
      </Section>

      <Section title="Wordmark">
        <Wordmark />
      </Section>

      <Section title="WelcomeScreen: try a short name, or 'taken_one' (taken) or 'admin' / 'simo' (not available)">
        <WelcomeScreen
          className="min-h-0"
          suggestion="SwishFan482"
          onSubmit={async (n) =>
            n === "taken_one" ? { ok: false, status: "taken" } : RESERVED_SAMPLES.includes(n) ? { ok: false, status: "reserved" } : { ok: true }
          }
        />
      </Section>

      <Section title="AppHeader and ProfileSheet: tap the avatar">
        <AppHeader name="SwishFan482" balanceCents={10000} record={{ won: 7, lost: 4 }} since="2026-11-14T20:00:00Z" />
        {/* Claim ready (STO-22): the pill glows gold and opens the claim modal. Collecting here calls the real RPC, so it fails without a session. */}
        <BalanceProvider serverCents={8000}>
          <ClaimProvider status={{ claimable: true, wheelCents: SAMPLE_WHEEL, modalShownToday: true }}>
            <AppHeader name="SwishFan482" balanceCents={8000} />
          </ClaimProvider>
        </BalanceProvider>
        <ProfileSheetDemo />
      </Section>
    </>
  );
}

// A few names from the seeded reserved list, so the catalog shows the error you get on submit.
const RESERVED_SAMPLES = ["admin", "simo"];

function ProfileSheetDemo() {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>Open the profile sheet</Button>
      <ProfileSheet open={open} onOpenChange={setOpen} name="SwishFan482" balanceCents={10000} since="2026-11-14T20:00:00Z" record={{ won: 12, lost: 9 }} />
    </>
  );
}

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
          <Button variant="reward">Spin</Button>
          <Button variant="reward" disabled>Spin</Button>
          <Button variant="ghost" disabled>Ghost</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button shape="control">Control corners</Button>
          <Button variant="secondary" size="icon" aria-label="Icon only">+</Button>
          <Button variant="secondary" size="icon" aria-label="Icon only, disabled" disabled>+</Button>
        </div>
      </Section>

      <Section title="Button: YES / NO variants, generic (pick buttons, with the 19/15px picked label, are under PickButtons)">
        <div className="flex gap-3">
          <Button variant="yes" shape="control" className="flex-1" aria-pressed={picked === "yes"} onClick={() => setPicked("yes")}>
            YES
          </Button>
          <Button variant="no" shape="control" className="flex-1" aria-pressed={picked === "no"} onClick={() => setPicked("no")}>
            NO
          </Button>
        </div>
        <div className="flex gap-3">
          <Button variant="yes" shape="control" className="flex-1" disabled>YES</Button>
          <Button variant="no" shape="control" className="flex-1" disabled>NO</Button>
        </div>
        <div className="flex gap-3">
          <Button variant="yes" shape="control" className="flex-1" aria-pressed disabled>YES</Button>
          <Button variant="no" shape="control" className="flex-1" aria-pressed disabled>NO</Button>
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
              <DrawerTitle>Sheet title</DrawerTitle>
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

      <h2 className="pt-8 text-[26px] font-extrabold tracking-[-0.02em]">Storyline components</h2>
      <StorylineComponents />
    </div>
  );
}
