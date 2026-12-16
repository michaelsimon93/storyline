"use client";

import { useState } from "react";
import type * as React from "react";
import Link from "next/link";
import { ComingSoon, TrophyIcon } from "@/components/ComingSoon";
import { buttonVariants } from "@/components/ui/button";
import { initials } from "@/components/storyline/AvatarButton";
import { MessageScreen } from "@/components/storyline/MessageScreen";
import { buildBoard, medalOf, type LeaderRow } from "@/lib/leaderboard";
import { formatMoney, formatSignedMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

// Why (STO-236, canvas board B2, Michael Dec 15): a top-3 podium, then plain rows on the background, and your own row
// pinned in glass above the tab bar so you always see where you stand. Only Return shows (no record), colored and
// signed like the Picks tab, since the sign is the cue that isn't color (design.md §4, §7). Sizes start at the 320
// board's and step up from 360px (Michael: the 402 type felt clunky at 320). Wins and Volume are tabs that say
// "coming soon" until they rank (Michael, Dec 16).

const CATEGORIES = [
  { id: "return", label: "Return" },
  { id: "wins", label: "Wins" },
  { id: "volume", label: "Volume" },
] as const;
type Category = (typeof CATEGORIES)[number]["id"];

export function Leaderboard({ rows, name }: { rows: LeaderRow[]; name: string }) {
  const [tab, setTab] = useState<Category>("return");
  return (
    <div className="pt-3">
      <CategoryTabs value={tab} onChange={setTab} />
      <div role="tabpanel" id={`leaders-${tab}`} aria-labelledby={`leaders-tab-${tab}`}>
        {tab === "return" ? (
          <ReturnBoard rows={rows} name={name} />
        ) : (
          <ComingSoon
            // The tabs row sits above the frame, so it gives up that height to keep the screen from scrolling.
            className="min-h-[calc(100dvh-15rem)] pt-[max(0px,calc((100dvh-15rem-21rem)/2))]"
            title={tab === "wins" ? "Wins" : "Volume"}
            line={`A board for most ${tab === "wins" ? "wins" : "volume"} is on its way. Your stats count from day one.`}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Underline text tabs (Michael, Dec 15, after Novig's Ranks screen): left-aligned, the active one in --text over a 3px bar.
 * The ARIA tabs pattern (design.md §7): one tab stop, arrow keys and Home/End move between tabs and select them.
 */
function CategoryTabs({ value, onChange }: { value: Category; onChange: (c: Category) => void }) {
  const select = (i: number) => {
    const next = CATEGORIES[(i + CATEGORIES.length) % CATEGORIES.length].id;
    onChange(next);
    document.getElementById(`leaders-tab-${next}`)?.focus();
  };
  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: CATEGORIES.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    select(to);
  };
  return (
    <div role="tablist" aria-label="Rank by" className="-mx-6 flex gap-6 border-b border-border-subtle px-6">
      {CATEGORIES.map((c, i) => {
        const active = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            role="tab"
            id={`leaders-tab-${c.id}`}
            aria-selected={active}
            // Only the selected tab's panel is rendered, so only it is controlled.
            aria-controls={active ? `leaders-${c.id}` : undefined}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(c.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "relative min-h-11 text-[14px] font-semibold min-[360px]:text-[17px]",
              active ? "text-text after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-sm after:bg-text" : "text-text-muted",
            )}
          >
            {c.label}
          </button>
        );
      })}
    </div>
  );
}

function ReturnBoard({ rows, name }: { rows: LeaderRow[]; name: string }) {
  if (rows.length === 0) {
    return (
      <MessageScreen
        className="min-h-[calc(100dvh-15rem)] pt-[max(0px,calc((100dvh-15rem-21rem)/2))]"
        tone="reward"
        icon={<TrophyIcon />}
        headline="No leaders yet"
        line="The board fills in as picks settle. Get one in today and you could open at #1."
        action={
          <Link href="/" className={buttonVariants({ variant: "primary" })}>
            Open today&apos;s stories
          </Link>
        }
      />
    );
  }
  const board = buildBoard(rows);
  return (
    // pb leaves room for the pinned row, so the last row can scroll clear of it.
    <div className="pb-20">
      <Podium rows={board.podium} />
      {board.rest.length > 0 && (
        <ol aria-label="More leaders" className="flex flex-col">
          {board.rest.map((r) => (
            <BoardRow key={`${r.rank}-${r.display_name}`} row={r} />
          ))}
        </ol>
      )}
      <PinnedRow me={board.me} name={name} />
    </div>
  );
}

const RING = { gold: "border-reward shadow-podium-gold", silver: "border-medal-silver", bronze: "border-medal-bronze" } as const;
const BADGE = { gold: "bg-reward", silver: "bg-medal-silver", bronze: "bg-medal-bronze" } as const;

/** #2, #1, #3 left to right, #1 raised. Each tile fades into the background; the avatar overlaps its top edge. */
function Podium({ rows }: { rows: LeaderRow[] }) {
  // Visual order puts #1 in the middle; the list order (and screen readers) stays 1, 2, 3.
  const order = [1, 0, 2];
  return (
    <ol aria-label="Top three" className="grid grid-cols-3 items-end gap-1.5 pt-5 pb-2 min-[360px]:gap-2">
      {rows.map((r, i) => (
        <li key={`${r.rank}-${r.display_name}`} style={{ order: order.indexOf(i) }} className="min-w-0">
          <PodiumStep row={r} first={i === 0} />
        </li>
      ))}
    </ol>
  );
}

function PodiumStep({ row, first }: { row: LeaderRow; first: boolean }) {
  // The podium is the first three rows, so rank is 1-3 and there's always a medal. (With ranks 1, 2, 3, 3 the second #3
  // sits first in the list, without a medal: rare, and the list never shows medals.)
  const medal = medalOf(row.rank) ?? "bronze";
  return (
    <div className="flex flex-col items-center">
      <div className="relative z-10">
        <div
          aria-hidden="true"
          className={cn(
            "flex items-center justify-center rounded-full border-[3px] bg-surface-raised font-semibold text-text",
            first ? "size-[60px] text-[18px] min-[360px]:size-[92px] min-[360px]:text-[28px]" : "size-12 text-[15px] min-[360px]:size-[72px] min-[360px]:text-[22px]",
            RING[medal],
          )}
        >
          {initials(row.display_name)}
        </div>
        <span
          className={cn(
            "absolute -bottom-2 left-1/2 flex size-[22px] -translate-x-1/2 items-center justify-center rounded-full border-2 border-bg font-display text-[13px] leading-none font-extrabold text-medal-ink min-[360px]:size-[26px] min-[360px]:text-[15px]",
            BADGE[medal],
          )}
        >
          <span className="sr-only">Rank </span>
          {row.rank}
        </span>
      </div>
      <div
        className={cn(
          "-mt-6 flex w-full flex-col items-center gap-0.5 rounded-t-tile bg-linear-to-b from-surface-2 to-bg px-1 pt-9 min-[360px]:-mt-9 min-[360px]:pt-12",
          first ? "pb-6 min-[360px]:pb-8" : "pb-3 min-[360px]:pb-4",
        )}
      >
        <span className="max-w-full truncate text-[12px] font-semibold text-text min-[360px]:text-[14px]">
          {row.display_name}
          {row.is_me && <span className="sr-only"> (you)</span>}
        </span>
        <ReturnValue cents={row.return_cents} className="text-[19px] min-[360px]:text-[28px]" />
      </div>
    </div>
  );
}

function BoardRow({ row }: { row: LeaderRow }) {
  return (
    <li className="flex h-[54px] items-center gap-3 border-b border-border-subtle last:border-b-0 min-[360px]:h-16">
      <span className="w-6 shrink-0 text-[15px] font-semibold text-text-muted tabular-nums">
        <span className="sr-only">Rank </span>
        {row.rank}
      </span>
      <Disc name={row.display_name} />
      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-text min-[360px]:text-[16px]">
        {row.display_name}
        {row.is_me && <span className="sr-only"> (you)</span>}
      </span>
      <ReturnValue cents={row.return_cents} className="text-[19px] min-[360px]:text-[24px]" />
    </li>
  );
}

/**
 * Your row, always in view above the tab bar (layout A's pinned row, kept under B2). Off the board it says how to get
 * on (Michael, Dec 15: you're listed once a pick wins or loses); on it, how far you are from the next rank up.
 */
function PinnedRow({ me, name }: { me: LeaderRow | null; name: string }) {
  const line = !me
    ? "You join the board once a pick wins or loses"
    : me.behind_rank == null || me.behind_cents == null
      ? "Top of the board"
      : `${formatMoney(me.behind_cents)} behind #${me.behind_rank}`;
  return (
    <section
      aria-label="Your rank"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] z-20"
    >
      <div className="pointer-events-auto mx-auto flex max-w-[390px] px-4">
        <div className="glass flex min-h-[64px] w-full items-center gap-3 rounded-card px-4 py-2.5 shadow-pill">
          <span className="w-6 shrink-0 text-[17px] font-bold text-text tabular-nums">
            {me ? (
              <>
                <span className="sr-only">Rank </span>
                {me.rank}
              </>
            ) : (
              <>
                <span aria-hidden="true">–</span>
                <span className="sr-only">Not ranked yet</span>
              </>
            )}
          </span>
          <Disc name={name} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[15px] font-semibold text-text min-[360px]:text-[16px]">{name}</span>
            <span className="text-[13px] leading-snug text-text-muted">{line}</span>
          </span>
          {me && <ReturnValue cents={me.return_cents} className="text-[20px] min-[360px]:text-[24px]" />}
        </div>
      </div>
    </section>
  );
}

function Disc({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-[34px] shrink-0 items-center justify-center rounded-full bg-surface-raised text-[13px] font-semibold text-text min-[360px]:size-11 min-[360px]:text-[15px]"
    >
      {initials(name)}
    </span>
  );
}

/** Return as on the Picks tab: signed, --win above zero, --loss below, neutral at $0.00. */
function ReturnValue({ cents, className }: { cents: number; className?: string }) {
  return (
    <span
      className={cn(
        "shrink-0 font-display leading-none font-extrabold tabular-nums",
        cents > 0 ? "text-win" : cents < 0 ? "text-loss" : "text-text",
        className,
      )}
    >
      {formatSignedMoney(cents)}
    </span>
  );
}
