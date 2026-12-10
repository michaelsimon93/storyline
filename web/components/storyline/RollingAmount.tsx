"use client";

import * as React from "react";
import { formatBalance } from "@/lib/money";

// Why: after the daily claim the balance rolls up like a slot machine instead of a "$10 added" toast, which sat on top
// of the ticker and tab bar on iPhone (STO-224, Michael Dec 10). Only the digits that change spin: each one makes one
// full turn and lands on its new value, and the reels stop left to right. It plays once, then calls onDone.
// Durations come from the motion tokens (design.md §2), read at run time like the toast's. Under reduced motion there
// is no roll: the new amount just shows and onDone fires at once.
// Visual only: the caller puts the real amount in screen-reader text and hides this from assistive tech.

/** A CSS time token ("700ms", "0.7s") in ms, or 0 when it's missing (tests, where tokens.css isn't loaded). */
function tokenMs(name: string): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const ms = raw.endsWith("ms") ? parseFloat(raw) : raw.endsWith("s") ? parseFloat(raw) * 1000 : NaN;
  return ms > 0 ? ms : 0;
}

const DIGIT = /\d/;
// One digit's height. Inline rather than a Tailwind arbitrary value (design.md §2): it must follow the pill's font size.
const EM = { height: "1em" } as const;

interface Column {
  char: string;
  /** For a changing digit, the reel: the old digit, one full turn, then the new digit. */
  reel?: number[];
}

/** Lines the two amounts up from the right (cents under cents) and marks which digits roll. */
export function rollColumns(fromCents: number, toCents: number): Column[] {
  const from = formatBalance(fromCents);
  const to = formatBalance(toCents);
  const offset = from.length - to.length;
  return [...to].map((char, i) => {
    const old = from[i + offset];
    if (!old || !DIGIT.test(old) || !DIGIT.test(char) || old === char) return { char };
    const start = Number(old);
    const steps = ((Number(char) - start + 10) % 10) + 10;
    return { char, reel: Array.from({ length: steps + 1 }, (_, k) => (start + k) % 10) };
  });
}

export function RollingAmount({ fromCents, toCents, onDone }: { fromCents: number; toCents: number; onDone: () => void }) {
  const columns = rollColumns(fromCents, toCents);
  const reels = columns.filter((c) => c.reel).length;
  // Decided on the first render, so the reels paint at the old digits straight away and the new amount never flashes
  // first. It only mounts in the browser, right after a collect, so window is there.
  const [state, setState] = React.useState<"still" | "ready" | "rolling">(() =>
    reels === 0 || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "still" : "ready",
  );
  const [timing] = React.useState(() => ({ roll: tokenMs("--motion-roll"), stagger: tokenMs("--motion-roll-stagger") }));
  const done = React.useRef(onDone);
  done.current = onDone;

  React.useEffect(() => {
    if (state === "still") {
      done.current();
      return;
    }
    const t = timing;
    // Two frames so the reels paint at the old digit before the transition to the new one starts.
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => setState("rolling"))));
    const timer = setTimeout(() => done.current(), t.roll + t.stagger * (reels - 1) + tokenMs("--motion-roll-hold"));
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
    // Plays once per mount: the caller remounts it (a new key) for a new roll.
  }, []);

  if (state === "still") return <>{formatBalance(toCents)}</>;
  let reelIndex = 0;
  return (
    <span className="inline-flex" data-rolling={state === "rolling" || undefined}>
      {columns.map((col, i) => {
        if (!col.reel) return <span key={i}>{col.char}</span>;
        const order = reelIndex++;
        const last = col.reel.length - 1;
        return (
          // The invisible digit sets the width; the reel slides inside a 1em window.
          <span key={i} className="relative inline-block overflow-hidden" style={EM}>
            <span className="invisible">{col.char}</span>
            <span
              data-reel
              className="absolute inset-x-0 top-0 flex flex-col items-center"
              style={{
                transform: `translateY(${state === "rolling" ? -last : 0}em)`,
                transitionProperty: "transform",
                transitionDuration: `${timing.roll + timing.stagger * order}ms`,
                transitionTimingFunction: "var(--ease-roll)",
              }}
            >
              {col.reel.map((d, k) => (
                <span key={k} className="block" style={EM}>
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
