"use client";

import * as React from "react";
import { TAB_ICONS } from "@/lib/tabs";
import { formatBalance } from "@/lib/money";
import { sliceAt } from "@/lib/spin";

// Why: the daily spin's wheel (canvas row "Daily claim: spin to collect", variant B; STO-248). It is drawn, not
// decided: the parent passes the rotation to land on, worked out from the server's amount (lib/spin.ts), so nothing
// about a flick (speed, direction) can change what's paid. A drag or flick on the wheel just asks to spin, the same as
// the Spin button. The wheel is hidden from screen readers: the button is the accessible way to spin, and the
// result is said in words by the modal.
// Colors are tokens only (design.md §2): slices alternate --surface-2 and --reward-soft, a --reward rim and pointer,
// the book in the hub. The landed slice fills --reward so the amount reads before the title changes. Sizes are SVG
// units and an inline box size (240px, the mock's), not new Tailwind arbitrary values (design.md §2).

const SIZE = 240;
const R = SIZE / 2;
const RIM = 8;
const HUB = 30;
const FLICK_PX = 12; // a drag at least this long counts as a flick; shorter is a tap and does nothing

function point(radius: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [R + radius * Math.cos(rad), R + radius * Math.sin(rad)];
}

export function SpinWheel({
  layout,
  rotationDeg,
  durationMs,
  landed,
  onFlick,
  disabled = false,
}: {
  /** Slice amounts in cents, clockwise from 12 o'clock. */
  layout: number[];
  rotationDeg: number;
  /** How long the turn to rotationDeg takes; 0 jumps straight there (reduced motion). */
  durationMs: number;
  /** The spin has stopped: highlight the slice under the pointer. */
  landed: boolean;
  onFlick?: () => void;
  disabled?: boolean;
}) {
  const start = React.useRef<{ x: number; y: number } | null>(null);
  const n = layout.length;
  const slice = 360 / n;
  const inner = R - RIM;
  const win = landed ? sliceAt(n, rotationDeg) : -1;

  return (
    <div
      aria-hidden="true"
      data-slot="spin-wheel"
      style={{ width: SIZE, maxWidth: "100%", aspectRatio: "1" }}
      className="relative mx-auto touch-none select-none"
      onPointerDown={(e) => { if (!disabled) start.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s || disabled) return;
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) >= FLICK_PX) onFlick?.();
      }}
      onPointerCancel={() => { start.current = null; }}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full overflow-visible">
        <g
          style={{
            transform: `rotate(${rotationDeg}deg)`,
            transformOrigin: "50% 50%",
            transition: durationMs > 0 ? `transform ${durationMs}ms var(--ease-spin)` : "none",
          }}
        >
          <circle cx={R} cy={R} r={R - RIM / 2} fill="var(--surface-2)" stroke="var(--reward)" strokeWidth={RIM} />
          {layout.map((amount, i) => {
            const a0 = i * slice;
            const a1 = a0 + slice;
            const [x0, y0] = point(inner, a0);
            const [x1, y1] = point(inner, a1);
            const [tx, ty] = point(inner * 0.68, a0 + slice / 2);
            const won = i === win;
            return (
              <g key={i}>
                <path
                  d={`M${R} ${R} L${x0} ${y0} A${inner} ${inner} 0 0 1 ${x1} ${y1} Z`}
                  fill={won ? "var(--reward)" : i % 2 ? "var(--reward-soft)" : "var(--surface-2)"}
                  stroke="var(--reward-border)"
                  strokeWidth={1}
                />
                <text
                  x={tx}
                  y={ty}
                  transform={`rotate(${a0 + slice / 2} ${tx} ${ty})`}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={won ? "var(--reward-ink)" : "var(--reward-light)"}
                  fontSize={17}
                  className="font-display font-extrabold"
                >
                  {formatBalance(amount)}
                </text>
              </g>
            );
          })}
          {/* Pegs on the rim, one per slice edge, like the mock's. */}
          {layout.map((_, i) => {
            const [px, py] = point(R - RIM / 2, i * slice);
            return <circle key={i} cx={px} cy={py} r={2} fill="var(--reward-light)" />;
          })}
        </g>
        <circle cx={R} cy={R} r={HUB} fill="var(--surface)" stroke="var(--reward)" strokeWidth={4} />
        <g
          transform={`translate(${R - 13} ${R - 13}) scale(${26 / 24})`}
          fill="none"
          stroke="var(--reward)"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {TAB_ICONS["/"].map((d) => <path key={d} d={d} />)}
        </g>
        {/* The pointer, fixed at 12 o'clock over the rim. */}
        <path d={`M${R - 11} -6 L${R + 11} -6 L${R} 16 Z`} fill="var(--reward)" stroke="var(--reward-ink)" strokeWidth={1.5} strokeLinejoin="round" />
      </svg>
    </div>
  );
}
