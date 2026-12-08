import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PickRow, type PickRowKind } from "@/components/storyline/PickRow";
import { SURFACE_COLOR, TEXT_MUTED_COLOR } from "@/lib/brand-colors";
import { GLOW_MIX, MIN_CONTRAST, contrastRatio, parseHex, teamGlow } from "@/lib/team-contrast";

const base = { playerName: "Jayson Tatum", lineLabel: "25+ PTS", side: "yes", priceCents: 58, stakeCents: 500, teamColor: "#007A33" } as const;
const text = (k: PickRowKind, extra = {}) => {
  const { container } = render(<ul><PickRow {...base} kind={k} {...extra} /></ul>);
  return container.textContent!;
};

describe("PickRow (design.md §6)", () => {
  it.each<[PickRowKind, object, string[]]>([
    ["live", { nowCents: 71 }, ["Live · 71%", "$5 pays $8.62"]],
    ["live", { timeLabel: "Q3" }, ["Live · Q3", "$5 pays $8.62"]],
    ["live", { nowCents: 71, liveStat: "18 PTS so far" }, ["Live · 71%", "18 PTS so far"]],
    ["upcoming", { timeLabel: "7:30 PM" }, ["7:30 PM", "$5 pays $8.62"]],
    ["result-pending", {}, ["Pending"]],
    ["won", {}, ["Won", "$8.62"]],
    ["lost", {}, ["Lost", "$5.00"]],
    ["ruled-out", {}, ["Ruled out", "$5.00 refund pending"]],
    ["ruled-out", { refunded: true }, ["Ruled out", "$5.00 refunded"]],
    ["didnt-play", {}, ["Didn't play", "$5.00 refunded"]],
  ])("%s shows its words, never color alone", (kind, extra, words) => {
    const t = text(kind, extra);
    words.forEach((w) => expect(t).toContain(w));
  });

  it("a ruled-out pick doesn't say refunded until the market voids", () => {
    expect(text("ruled-out")).not.toContain("refunded");
  });

  it("shows the market line: line, side and price", () => {
    render(<ul><PickRow {...base} kind="won" /></ul>);
    expect(screen.getByText("25+ PTS · YES at 58%")).toBeInTheDocument();
  });

  it("only a live pick shows the Live dot", () => {
    const { container, rerender } = render(<ul><PickRow {...base} kind="live" nowCents={71} /></ul>);
    expect(container.querySelector(".bg-live")).not.toBeNull();
    rerender(<ul><PickRow {...base} kind="upcoming" timeLabel="7:30 PM" /></ul>);
    expect(container.querySelector(".bg-live")).toBeNull();
  });

  it("shows the headshot, and the initials when there is none or it fails to load", () => {
    const { rerender } = render(<ul><PickRow {...base} kind="won" headshotUrl="https://a.espncdn.com/x.png" /></ul>);
    const disc = screen.getByTestId("pick-disc");
    expect(disc).toHaveAttribute("data-kind", "headshot");
    fireEvent.error(disc.querySelector("img")!);
    expect(disc).toHaveAttribute("data-kind", "initials");
    expect(disc).toHaveTextContent("JT");
    rerender(<ul><PickRow {...base} kind="won" headshotUrl={null} /></ul>);
    expect(screen.getByTestId("pick-disc")).toHaveTextContent("JT");
  });
});

// STO-213: the cell's team glow sits under text, so the dimmest ink (--text-muted) must hold 4.5:1 at the glow's
// strongest point (the left edge; it fades to --surface) for every team in the real table, and the status words too.
describe("PickRow team glow contrast (STO-213)", () => {
  const css = readFileSync("app/tokens.css", "utf8");
  const token = (n: string) => parseHex(css.match(new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, "i"))![1]);
  const source = readFileSync("../worker/src/domain/nbaTeams.ts", "utf8");
  const teams = [...source.matchAll(/abbr: "(\w+)".*?primary: "(#[0-9A-Fa-f]{6})", secondary: "(#[0-9A-Fa-f]{6})"/g)].map((m) => ({ abbr: m[1], primary: m[2], secondary: m[3] }));

  it("every team's primary and secondary ends hold 4.5:1 for muted, primary and status text", () => {
    expect(teams).toHaveLength(30);
    const worst: string[] = [];
    for (const t of teams) {
      const { unmount } = render(<ul><PickRow {...base} teamColor={t.primary} secondaryColor={t.secondary} kind="won" /></ul>);
      const cell = screen.getByTestId("pick-cell");
      for (const end of ["glowStart", "glowEnd"] as const) {
        const glow = parseHex(cell.dataset[end]!);
        for (const ink of ["text-muted", "text", "win", "loss", "void"]) {
          const r = contrastRatio(glow, token(ink));
          if (r < MIN_CONTRAST) worst.push(`${t.abbr} ${end} ${ink} ${r.toFixed(2)}`);
        }
      }
      unmount();
    }
    expect(worst).toEqual([]);
  });

  it("the cell runs from the primary to the secondary, with no plain-surface gap", () => {
    render(<ul><PickRow {...base} kind="won" teamColor="#007A33" secondaryColor="#BA9653" /></ul>);
    const cell = screen.getByTestId("pick-cell");
    expect(cell.dataset.glowStart).not.toBe(cell.dataset.glowEnd);
    expect(cell.style.backgroundImage).toMatch(/^linear-gradient/);
    expect(cell.style.backgroundImage).not.toContain("var(--surface)");
  });

  it("most teams keep the full glow; a light color (Spurs silver) gets a fainter one", () => {
    expect(teamGlow("#007A33", SURFACE_COLOR, TEXT_MUTED_COLOR).mix).toBe(GLOW_MIX);
    expect(teamGlow("#C4CED4", SURFACE_COLOR, TEXT_MUTED_COLOR).mix).toBeLessThan(GLOW_MIX);
  });
});
