"use client";

import * as React from "react";
import { SURFACE_COLOR, TEXT_MUTED_COLOR } from "@/lib/brand-colors";
import { LINE_AT, type LiveView } from "@/lib/live-stats";
import { teamGlow } from "@/lib/team-contrast";
import { teamLogoUrl } from "@/lib/team-logos";
import { cn } from "@/lib/utils";

// Why: the stats side only lays out a LiveView (lib/live-stats.ts decides every word and number), so the story card
// and the My Picks pick sheet show the same tile from the same data (design.md §3 "Live stats side", spec §4).
// The tile reads as one sentence to screen readers; the parts underneath are aria-hidden, the meter included.

const PERIOD_WORDS: Record<string, string> = { Q1: "first quarter", Q2: "second quarter", Q3: "third quarter", Q4: "fourth quarter", HALF: "halftime", OT: "overtime" };

/** "third quarter", "end of the third quarter", "double overtime". Unknown labels are read as written. */
function periodWords(label: string): string {
  if (PERIOD_WORDS[label]) return PERIOD_WORDS[label];
  const end = /^END (Q[1-4]|OT)$/.exec(label);
  if (end) return `end of the ${PERIOD_WORDS[end[1]]}`;
  const ot = /^(\d)OT$/.exec(label);
  if (ot) return ot[1] === "2" ? "double overtime" : `${ot[1]} overtimes`;
  return label;
}

/** "6:20" reads as is; under a minute ESPN sends "45.3", which reads as "45.3 seconds". */
function clockWords(clock: string): string {
  return clock.includes(":") ? clock : `${clock} seconds`;
}

const STAT_WORDS: Record<string, string> = { PTS: "points", REB: "rebounds", AST: "assists", "3PM": "threes", PRA: "points, rebounds and assists" };

/** The one sentence the tile reads as (design.md §3), away team first like the tile: "BOS 74, NYK 78, 6:20 left in the third quarter. 18 of 25 points, 7 to go." */
export function liveSummary(v: LiveView, playerName: string): string {
  const period = periodWords(v.periodLabel);
  const when = v.phase === "final" ? "final" : v.clock ? `${clockWords(v.clock)} left in ${/^Q/.test(v.periodLabel) ? "the " : ""}${period}` : period;
  const stale = v.staleLabel ? ` ${v.staleLabel}.` : "";
  return `${v.away.abbr} ${v.away.score}, ${v.home.abbr} ${v.home.score}, ${when}. ${playerName} ${v.value} of ${v.line} ${STAT_WORDS[v.statLabel] ?? v.statLabel}${v.note ? `, ${v.note}` : ""}.${stale}`;
}

function glow(hex: string) {
  return teamGlow(hex, SURFACE_COLOR, TEXT_MUTED_COLOR).color;
}

/** The team's logo (36px, the scores' height); its abbreviation if the image fails. Decorative: the tile's summary names the teams. */
function TeamMark({ abbr }: { abbr: string }) {
  const url = teamLogoUrl(abbr);
  const [brokenUrl, setBrokenUrl] = React.useState<string | null>(null);
  if (brokenUrl === url) return <span data-testid="team-abbr" className="min-w-9 text-center text-[17px] font-bold tracking-[0.06em] text-text-3">{abbr}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- a 36px CDN logo; next/image would need ESPN allow-listed for no gain
  return <img data-testid="team-logo" src={url} alt="" onError={() => setBrokenUrl(url)} className="size-9 shrink-0 object-contain" />;
}

function Scoreboard({ v }: { v: LiveView }) {
  const score = (side: "home" | "away") => (
    <span className={cn("text-[34px] leading-none font-extrabold", v.loser === side ? "text-text-muted" : "text-text")}>{v[side].score}</span>
  );
  const team = (side: "home" | "away") => <TeamMark abbr={v[side].abbr} />;
  const home = glow(v.home.primary), away = glow(v.away.primary);
  return (
    <div
      data-testid="live-scoreboard"
      className="px-3.5 py-3"
      style={{ backgroundImage: `linear-gradient(100deg, ${away} 0%, ${away} 25%, ${home} 75%, ${home} 100%)` }}
    >
      <div className="flex items-center justify-between font-display uppercase">
        <span className="flex items-center gap-2.5">{team("away")}{score("away")}</span>
        {v.phase === "final" ? (
          <span className="font-sans text-xs font-bold tracking-[0.1em] text-text">FINAL</span>
        ) : (
          <span className="flex flex-col items-center leading-none">
            <span data-testid="live-period" className="text-[17px] leading-none font-bold tracking-[0.06em] text-text-2">{v.periodLabel}</span>
            {v.clock && <span data-testid="live-clock" className="mt-1 font-sans text-xs font-semibold tabular-nums text-text-muted">{v.clock}</span>}
          </span>
        )}
        <span className="flex items-center gap-2.5">{score("home")}{team("home")}</span>
      </div>
    </div>
  );
}

/** Track, zone past the line, team-colored fill to the value, the line tick and a knob. Never overflows. */
export function LiveMeter({ v }: { v: LiveView }) {
  const knob = 18, track = 12;
  return (
    <div data-testid="live-meter" className="relative w-full" style={{ height: knob }}>
      <div className="absolute inset-x-0" style={{ top: (knob - track) / 2, height: track }}>
        <div className="absolute inset-0 rounded-pill bg-surface-raised" />
        <div data-testid="live-meter-zone" className="absolute inset-y-0 right-0 rounded-r-pill" style={{ left: `${LINE_AT * 100}%`, background: v.zone }} />
        <div data-testid="live-meter-fill" className="absolute inset-y-0 left-0 rounded-l-pill" style={{ width: `${Math.min(v.position, LINE_AT) * 100}%`, background: v.fill }} />
        <div className="absolute -top-[3px] -bottom-[3px] w-0.5 bg-text" style={{ left: `calc(${LINE_AT * 100}% - 1px)` }} />
      </div>
      <div
        data-testid="live-meter-knob"
        className="absolute top-0 rounded-pill bg-text shadow-[0_0_0_2px_var(--surface)]"
        style={{ width: knob, height: knob, left: `clamp(0px, calc(${v.position * 100}% - ${knob / 2}px), calc(100% - ${knob}px))` }}
      />
    </div>
  );
}

export function LiveStatsSide({ v, playerName, className }: { v: LiveView; playerName: string; className?: string }) {
  return (
    <div
      role="group"
      aria-label={liveSummary(v, playerName)}
      data-testid="live-stats"
      className={cn("flex min-h-0 flex-1 flex-col overflow-hidden rounded-control border border-border-subtle bg-surface-2", className)}
    >
      <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col">
        <Scoreboard v={v} />
        <div className="flex flex-1 flex-col justify-evenly gap-2 border-t border-border-subtle px-3.5 pt-2.5 pb-3">
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display whitespace-nowrap uppercase">
                <span className="text-[30px] leading-none font-extrabold text-text">{v.value}</span>
                <span className="ml-1 text-[17px] font-bold tracking-[0.04em] text-text-muted">of {v.line} {v.statLabel}</span>
              </span>
              {v.note && <span data-testid="live-note" className="truncate text-xs font-semibold text-text-muted">{v.note}</span>}
            </div>
            <LiveMeter v={v} />
            {v.staleLabel && <span data-testid="live-stale" className="text-xs text-text-muted">{v.staleLabel}</span>}
          </div>
          <div className="grid grid-cols-4 gap-1 pt-1">
            {v.box.map((c) => (
              <div key={c.label} className="flex flex-col items-center">
                <span className="font-display text-xl leading-none font-extrabold text-text">{c.value}</span>
                <span className="mt-1 text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">{c.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
