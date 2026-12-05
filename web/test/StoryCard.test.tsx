import { readFileSync } from "node:fs";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CARD_SAMPLES, TEAM_COLORS } from "@/app/dev/components/sample-data";
import { CARD_STATES, StoryCard, type CardState } from "@/components/storyline/StoryCard";
import { MIN_CONTRAST, contrastRatio, parseHex, toHex, type Rgb } from "@/lib/team-contrast";

const sample = (name: string) => CARD_SAMPLES.find((s) => s.name === name)!.props;
const footer = (container: HTMLElement) => container.querySelector("article > div > div:last-child > p:last-child")?.textContent;

describe("StoryCard states (design.md §3)", () => {
  it("the catalog shows every state, each at least once", () => {
    const shown = new Set<CardState>(["loading", ...CARD_SAMPLES.map((s) => s.props.state)]);
    expect([...shown].sort()).toEqual([...CARD_STATES].sort());
  });

  it.each([
    ["open", "7:30 PM", "$5 pick · YES pays $8.62 · NO pays $11.90"],
    ["picked", "7:30 PM", "✓ YES at 58% · pays $8.62 if it hits"],
    ["ruled-out (picked)", "Ruled out", "Ruled out · $5 back when the game settles"],
    ["ruled-out (no pick)", "Ruled out", "Ruled out"],
    ["paused", "Paused", "Picks paused until trading resumes"],
    ["locked (picked)", "Locked", "Your YES at 58% · now 71%"],
    ["locked (no pick)", "Locked", "Picks closed at tip-off"],
    ["final-pending", "Final", "Result pending"],
    ["won", "Final", "WON · $8.62 paid"],
    ["lost", "Final", "LOST · $5.00"],
    ["void (didn't play)", "Void", "Didn't play · $5.00 refunded"],
    ["void (ruled out)", "Ruled out", "Ruled out · refunded"],
    ["final-no-pick", "Final", "Final · YES hit"],
    ["live (v1.1)", "Live · Q3", "Your YES at 58% · now 71%"],
  ])("%s shows badge %s and footer %s", (name, badge, text) => {
    const { container } = render(<StoryCard {...sample(name)} />);
    expect(container.querySelector("[data-kind]")!.textContent).toMatch(new RegExp(badge.replace("·", "·"), "i"));
    expect(footer(container)).toBe(text);
  });

  it("price delayed: buttons disabled with dashes, footer says Updating and keeps the last price", () => {
    const { container } = render(<StoryCard {...sample("price-delayed")} />);
    screen.getAllByRole("button").forEach((b) => expect(b).toBeDisabled());
    expect(screen.getAllByText("—")).toHaveLength(2);
    expect(footer(container)).toMatch(/^Updating….*YES 58%.*NO 42%/);
  });

  it("out of funds: a claim button replaces the pick buttons, and it fires onClaim", () => {
    const onClaim = vi.fn();
    render(<StoryCard {...sample("out-of-funds (claim ready)")} onClaim={onClaim} />);
    fireEvent.click(screen.getByRole("button", { name: "Collect $10 to keep playing" }));
    expect(onClaim).toHaveBeenCalledOnce();
    expect(screen.queryByText("YES")).toBeNull();
  });

  it("out of funds, already claimed: says when the next $10 comes and the buttons are disabled", () => {
    const { container } = render(<StoryCard {...sample("out-of-funds (claimed)")} />);
    expect(footer(container)).toBe("You have $3.20. Your next $10 unlocks tomorrow.");
    screen.getAllByRole("button").forEach((b) => expect(b).toBeDisabled());
  });

  it("status beats balance: a locked card ignores a low balance", () => {
    const { container } = render(<StoryCard {...sample("locked (no pick)")} balanceCents={100} />);
    expect(footer(container)).toBe("Picks closed at tip-off");
  });

  it("grayscale only on Ruled out and Void", () => {
    for (const s of CARD_SAMPLES) {
      const { container, unmount } = render(<StoryCard {...s.props} />);
      const gray = container.querySelector("article")!.className.includes("grayscale");
      expect(gray, s.name).toBe(s.props.state === "ruled-out" || s.props.state === "void");
      unmount();
    }
  });

  it("an open card lets the user pick, and loading has no buttons", () => {
    const onPick = vi.fn();
    const { unmount } = render(<StoryCard {...sample("open")} onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: /NO/ }));
    expect(onPick).toHaveBeenCalledWith("no");
    unmount();
    render(<StoryCard state="loading" />);
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});

describe("StoryCard art area (STO-152)", () => {
  const open = sample("open");
  const art = (over: Partial<typeof open.story>) => ({ ...open, story: { ...open.story, ...over } });

  it("shows the headshot with empty alt when there is one", () => {
    const { container } = render(<StoryCard {...art({ headshotUrl: "https://example.test/p.png" })} />);
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    expect(screen.queryByTestId("art-disc")).toBeNull();
  });

  it("falls back to the number disc when the image fails to load", () => {
    const { container } = render(<StoryCard {...art({ headshotUrl: "https://example.test/broken.png", jerseyNumber: "23" })} />);
    fireEvent.error(container.querySelector("img")!);
    const disc = screen.getByTestId("art-disc");
    expect(disc).toHaveTextContent("23");
    expect(disc).toHaveAttribute("data-kind", "number");
  });

  it("no headshot and no number: the same disc shows the player's initials", () => {
    render(<StoryCard {...art({ playerName: "Dalton Knecht", jerseyNumber: null })} />);
    const disc = screen.getByTestId("art-disc");
    expect(disc).toHaveTextContent("DK");
    expect(disc).toHaveAttribute("data-kind", "initials");
  });

  it("a one-word name gives one initial, a hyphenated surname its first letter", () => {
    const { unmount } = render(<StoryCard {...art({ playerName: "Nene", jerseyNumber: null })} />);
    expect(screen.getByTestId("art-disc")).toHaveTextContent("N");
    unmount();
    render(<StoryCard {...art({ playerName: "Shai Gilgeous-Alexander", jerseyNumber: null })} />);
    expect(screen.getByTestId("art-disc")).toHaveTextContent("SG");
  });
});

// STO-151: contrast with the --sheen overlay ON, over the real 30-team table. The sheen is a white gradient
// laid over the whole card, text included, so at its brightest point both text and background move toward
// white. We read the colors the component actually paints (name band = primary, disc = secondary, with
// initials and with a number) and measure the worst case from the peak alpha in tokens.css.
describe("StoryCard text contrast under the sheen (STO-151)", () => {
  const css = readFileSync("app/tokens.css", "utf8");
  const peakAlpha = Math.max(...[...css.match(/--sheen:[^;]*;/s)![0].matchAll(/rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/g)].map((m) => +m[1]));
  const token = (n: string) => parseHex(css.match(new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`, "i"))![1]);
  const toward = (c: Rgb, a: number): Rgb => c.map((v) => v * (1 - a) + 255 * a) as unknown as Rgb;
  const inkOf = (v: string) => token(v === "var(--text)" ? "text" : "bg");
  const rgbOf = (css: string): Rgb => css.match(/\d+/g)!.slice(0, 3).map(Number) as unknown as Rgb;

  const source = readFileSync("../worker/src/domain/nbaTeams.ts", "utf8");
  const teams = [...source.matchAll(/abbr: "(\w+)".*?primary: "(#[0-9A-Fa-f]{6})", secondary: "(#[0-9A-Fa-f]{6})"/g)].map((m) => ({ abbr: m[1], primary: m[2], secondary: m[3] }));

  it("reads the real table and the sheen's peak", () => {
    expect(teams).toHaveLength(30);
    expect(peakAlpha).toBeGreaterThan(0);
  });

  it("every team's name band, number disc and initials disc hold 4.5:1 with the sheen at full", () => {
    const worst: string[] = [];
    for (const t of teams) {
      for (const jerseyNumber of ["7", null]) {
        const { unmount } = render(
          <StoryCard {...sample("open")} story={{ ...sample("open").story, teamAbbr: t.abbr, jerseyNumber, primaryColor: t.primary, secondaryColor: t.secondary }} />,
        );
        for (const id of ["name-band", "art-disc"]) {
          const el = screen.getByTestId(id) as HTMLElement;
          const bg = rgbOf(el.style.backgroundColor);
          const ratio = contrastRatio(toward(bg, peakAlpha), toward(inkOf(el.style.color), peakAlpha));
          if (ratio < MIN_CONTRAST) worst.push(`${t.abbr} ${id} ${toHex(bg)} ${ratio.toFixed(2)}`);
        }
        unmount();
      }
    }
    expect(worst).toEqual([]);
  });

  it("Lakers gold keeps its color and takes dark ink", () => {
    render(<StoryCard {...sample("open")} story={{ ...sample("open").story, jerseyNumber: null, ...TEAM_COLORS.LAL }} />);
    const disc = screen.getByTestId("art-disc");
    expect(disc.style.color).toBe("var(--bg)");
    expect(toHex(rgbOf(disc.style.backgroundColor))).toBe("#fdb927");
  });
});
