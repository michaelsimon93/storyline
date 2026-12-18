import { readFileSync } from "node:fs";
import { render, screen, fireEvent } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CARD_SAMPLES, STORY, TEAM_COLORS } from "@/app/dev/components/sample-data";
import { teamInk } from "@/components/storyline/PlayerArt";
import { CARD_STATES, StoryCard, type CardState } from "@/components/storyline/StoryCard";
import { MIN_CONTRAST, contrastRatio, parseHex, toHex, type Rgb } from "@/lib/team-contrast";

const STORY_NO_POS = { ...STORY, position: null };
const sample = (name: string) => CARD_SAMPLES.find((s) => s.name === name)!.props;
const footer = (container: HTMLElement) => container.querySelector("article > div > div:last-child > div:last-child > p")?.textContent;

describe("StoryCard states (design.md §3)", () => {
  it("the catalog shows every state, each at least once", () => {
    const shown = new Set<CardState>(["loading", ...CARD_SAMPLES.map((s) => s.props.state)]);
    expect([...shown].sort()).toEqual([...CARD_STATES].sort());
  });

  it.each([
    ["open", null, "$5 pick · YES pays $8.62 · NO pays $11.90"],
    ["picked", null, "$5 pays $8.62 if it hits"],
    ["ruled-out (picked)", "Ruled out", "Ruled out · $5 back when the game settles"],
    ["ruled-out (no pick)", "Ruled out", "Ruled out"],
    ["paused", "Paused", "Picks paused until trading resumes"],
    ["locked (picked)", "Locked", "Your YES at 58% · now 71%"],
    ["locked (no pick)", "Locked", "Picks closed at tip-off"],
    ["final-pending", null, "Result pending"],
    ["won", null, "WON · $8.62"],
    ["lost", null, "LOST · $5.00"],
    ["void (didn't play)", "Void", "Didn't play · $5.00 refunded"],
    ["void (ruled out)", "Ruled out", "Ruled out · refunded"],
    ["final-no-pick", null, "Final · YES hit. You didn't pick this one."],
    ["live", null, "Your YES at 58% · now 71%"],
  ])("%s shows badge %s and footer %s", (name, badge, text) => {
    const { container } = render(<StoryCard {...sample(name)} />);
    expect(container.querySelector("[data-testid=status-badge]")?.textContent ?? null).toBe(badge);
    expect(footer(container)).toBe(text);
  });

  // STO-251: on the pick sheet the tiles carry the money, so the footer is dropped, except where a word explains an
  // icon-only badge (Ruled out, Didn't play) or says why the card is stuck (Paused, Price delayed).
  it.each([
    ["won", null], ["lost", null], ["picked", null], ["final-pending", null], ["live", null], ["locked (picked)", null],
    ["ruled-out (picked)", "Ruled out"], ["void (didn't play)", "Didn't play"], ["void (ruled out)", "Ruled out"],
    ["paused", "Picks paused until trading resumes"], ["price-delayed", "Last updated 2:45 PM ET"],
  ])("compactFooter: %s keeps footer %s", (name, text) => {
    const { container } = render(<StoryCard {...sample(name)} compactFooter />);
    expect(footer(container) ?? null).toBe(text);
  });

  // STO-197: the game's status takes the tip-off time's place in the line row; Live and Final have no corner badge.
  it.each([
    ["open", "at NYK · 7:30 PM ET"],
    ["locked (no pick)", "at NYK · 7:30 PM ET"],
    ["live", "at NYK · ● Live · Q3"],
    ["final-pending", "at NYK · Final"],
    ["won", "at NYK · Final"],
    ["lost", "at NYK · Final"],
    ["final-no-pick", "at NYK · Final"],
  ])("%s: the line row reads %s", (name, text) => {
    render(<StoryCard {...sample(name)} />);
    expect(screen.getByTestId("game-status").textContent).toBe(text);
  });

  it("live with no period (what the deck sends today) reads just Live", () => {
    render(<StoryCard {...sample("live")} period={undefined} />);
    expect(screen.getByTestId("game-status").textContent).toBe("at NYK · ● Live");
  });

  it("the line row drops the separator when the opponent is unknown", () => {
    render(<StoryCard {...sample("final-pending")} story={{ ...STORY, matchup: "" }} />);
    expect(screen.getByTestId("game-status").textContent).toBe("Final");
  });

  // STO-190: Locked shows a lock, not the word, but a screen reader still hears "Locked".
  it("locked: the badge is a lock icon, with the word only for screen readers", () => {
    render(<StoryCard {...sample("locked (no pick)")} />);
    const badge = screen.getByTestId("status-badge");
    expect(badge.querySelector("svg[data-icon=lock]")).not.toBeNull();
    expect(screen.getByText("Locked")).toHaveClass("sr-only");
  });

  // Dec 8: Ruled out went icon-only so it clears the centered headshot; the footer and screen readers keep the word.
  it("ruled out: the badge is an icon, with the word only for screen readers", () => {
    render(<StoryCard {...sample("ruled-out (picked)")} />);
    const badge = screen.getByTestId("status-badge");
    expect(badge.querySelector("svg[data-icon=ruled-out]")).not.toBeNull();
    expect(badge.querySelector(".sr-only")).toHaveTextContent("Ruled out");
    expect(screen.getByTestId("art-top-row")).toHaveTextContent("Ruled out");
  });

  // STO-204: the disc and tag center as one group above the name band. jsdom can't measure layout, so pin the
  // classes that make it: the badge row floats (out of flow), and the stage reserves the tag's lower half.
  it("the headshot and its tag center in the art, under a floating badge row", () => {
    render(<StoryCard {...sample("ruled-out (picked)")} />);
    expect(screen.getByTestId("art-top-row")).toHaveClass("absolute");
    expect(screen.getByTestId("art-stage")).toHaveClass("flex-1", "place-items-center", "pb-3");
    expect(screen.getByTestId("art-stage")).toContainElement(screen.getByTestId("hook-tag"));
  });

  it.each(["paused", "void (didn't play)"])(
    "%s: the badge keeps its visible word (only Locked and Ruled out are icon-only)",
    (name) => {
      render(<StoryCard {...sample(name)} />);
      const badge = screen.getByTestId("status-badge");
      expect(badge.querySelector("svg, .sr-only")).toBeNull();
    },
  );

  it("the hook icon: a flame for a hot streak, the bolt when the story names none", () => {
    render(<StoryCard {...sample("open")} />);
    expect(screen.getByTestId("hook-tag").querySelector("svg")).toHaveAttribute("data-icon", "flame");
    const { container } = render(<StoryCard {...sample("open")} story={{ ...STORY, hookIcon: undefined }} />);
    expect(container.querySelector("[data-testid=hook-tag] svg")).toHaveAttribute("data-icon", "bolt");
  });

  // STO-198: the hook moved onto the disc, so a card with a top-right badge shows both, not one in place of the other.
  it.each(["ruled-out (picked)", "locked (no pick)", "paused", "void (didn't play)"])(
    "%s: the status badge stays top right and the hook tag sits on the disc",
    (name) => {
      render(<StoryCard {...sample(name)} />);
      expect(screen.getByTestId("art-top-row")).toContainElement(screen.getByTestId("status-badge"));
      expect(screen.getByTestId("hook-tag")).toHaveTextContent(STORY.hook);
      expect(screen.getByTestId("art-top-row")).not.toHaveTextContent(STORY.hook);
    },
  );

  // The pick buttons per state: which are disabled, which side is pressed, whether prices show, and the footer
  // color. A swapped state (live buttons on a ruled-out card, prices on a result) would ship silently otherwise.
  it.each([
    // name, buttons disabled, pressed side, prices shown, footer class
    ["open", false, null, true, "text-text-muted"],
    ["picked", true, "yes", true, "text-yes-text"],
    ["ruled-out (picked)", true, "yes", false, "text-text-muted"],
    ["ruled-out (no pick)", true, null, false, "text-text-muted"],
    ["paused", true, null, false, "text-text-muted"],
    ["locked (picked)", true, "yes", true, "text-text-muted"],
    ["locked (no pick)", true, null, true, "text-text-muted"],
    ["final-pending", true, "yes", false, "text-void"],
    ["won", true, "yes", false, "text-win"],
    ["lost", true, "yes", false, "text-loss"],
    ["void (didn't play)", true, "yes", false, "text-void"],
    ["final-no-pick", true, null, false, "text-void"],
    ["live", true, "yes", true, "text-text-muted"],
  ] as const)("%s: buttons disabled=%s, pressed=%s, prices=%s, footer %s", (name, disabled, pressed, prices, cls) => {
    const { container } = render(<StoryCard {...sample(name)} />);
    const buttons = [...container.querySelectorAll<HTMLButtonElement>("[data-mode] button")];
    expect(buttons).toHaveLength(2);
    buttons.forEach((b) => expect(b.disabled).toBe(disabled));
    expect(buttons.filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent!.includes("YES") ? "yes" : "no")).toEqual(pressed ? [pressed] : []);
    expect(/\d+%/.test(buttons.map((b) => b.textContent).join(" "))).toBe(prices);
    expect(container.querySelector("article > div > div:last-child > div:last-child > p")!.className).toContain(cls);
  });

  it.each([
    ["locked (no pick)", "dimmed"], ["final-no-pick", "dimmed"], ["locked (picked)", "picked"], ["final-pending", "picked"],
    ["won", "picked"], ["ruled-out (no pick)", "disabled"], ["paused", "disabled"], ["price-delayed", "disabled"], ["open", "open"],
  ])("%s pick buttons are in %s mode", (name, mode) => {
    const { container } = render(<StoryCard {...sample(name)} />);
    expect(container.querySelector("[data-mode]")!.getAttribute("data-mode")).toBe(mode);
  });

  it("a locked card with no pick is dimmed, and one with a pick is not", () => {
    expect(render(<StoryCard {...sample("locked (no pick)")} />).container.querySelector("[data-mode]")!.className).toContain("opacity-55");
    expect(render(<StoryCard {...sample("locked (picked)")} />).container.querySelectorAll("[data-mode].opacity-55")).toHaveLength(0);
  });

  it("the footer slot is two lines tall on every card, so the buttons never move between states", () => {
    for (const s of CARD_SAMPLES) {
      const { container, unmount } = render(<StoryCard {...s.props} />);
      expect(container.querySelector("article > div > div:last-child > div:last-child")!.className, s.name).toContain("min-h-10");
      unmount();
    }
  });

  it("price delayed: buttons stay disabled but still show the last price, and the footer says when it was last updated", () => {
    const { container } = render(<StoryCard {...sample("price-delayed")} />);
    screen.getAllByRole("button").forEach((b) => expect(b).toBeDisabled());
    expect(screen.queryByText("—")).toBeNull();
    expect(screen.getByText("58%")).toBeInTheDocument();
    expect(screen.getByText("42%")).toBeInTheDocument();
    expect(footer(container)).toBe("Last updated 2:45 PM ET");
  });

  it("price delayed with no price ever: dashes on the buttons and a plain footer", () => {
    const { container } = render(<StoryCard {...{ ...sample("price-delayed"), prices: null }} />);
    expect(screen.getAllByText("—")).toHaveLength(2);
    expect(footer(container)).toBe("Waiting for a price");
  });

  it("out of funds: a claim button replaces the pick buttons, and it fires onClaim", () => {
    const onClaim = vi.fn();
    render(<StoryCard {...sample("out-of-funds (claim ready)")} onClaim={onClaim} />);
    fireEvent.click(screen.getByRole("button", { name: "Spin to keep playing" }));
    expect(onClaim).toHaveBeenCalledOnce();
    expect(screen.queryByText("YES")).toBeNull();
  });

  it("out of funds, already claimed: says when the next spin comes and the buttons are disabled", () => {
    const { container } = render(<StoryCard {...sample("out-of-funds (claimed)")} />);
    expect(footer(container)).toBe("You have $3.20. Your next spin unlocks tomorrow.");
    screen.getAllByRole("button").forEach((b) => expect(b).toBeDisabled());
  });

  // STO-174: before tip-off the corner is empty. Checked as text, so a time put back as a plain span still fails.
  it.each(["open", "picked", "price-delayed", "out-of-funds (claim ready)", "out-of-funds (claimed)"])(
    "%s: the top row is empty, the hook sits on the disc, and the tip-off time shows once (in the line row)",
    (name) => {
      const { container } = render(<StoryCard {...sample(name)} />);
      // STO-198: the hook moved out of the corner onto the headshot, so the corner has nothing before tip-off.
      expect(screen.getByTestId("art-top-row").textContent).toBe("");
      expect(screen.getByTestId("hook-tag").textContent).toBe(STORY.hook);
      expect(container.querySelector("article")!.textContent!.match(/7:30 PM/g)).toHaveLength(1);
    },
  );

  it("picked: the footer shows the stake the pick was placed with, not the current stake", () => {
    const picked = sample("picked");
    const { container } = render(<StoryCard {...picked} stakeCents={500} pick={{ side: "yes", priceCents: 58, stakeCents: 1000 }} />);
    expect(footer(container)).toBe("$10 pays $17.24 if it hits");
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

  it("shows the headshot with empty alt inside the ring disc when there is one", () => {
    const { container } = render(<StoryCard {...art({ headshotUrl: "https://example.test/p.png" })} />);
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("alt", "");
    const disc = screen.getByTestId("art-disc");
    expect(disc).toHaveAttribute("data-kind", "headshot");
    expect(disc).toContainElement(img);
  });

  // STO-209: a corner-lit linear gradient left the centered disc on the dark half. The art is a radial glow in the
  // band's color, centered behind the disc (canvas CardArt, design.md §3).
  it("the art is a team-color glow centered behind the disc, in the name band's color", () => {
    render(<StoryCard {...open} />);
    const bg = screen.getByTestId("art").style.backgroundImage;
    // The full string, so swapped stops (a lit rim around a dark center) also fail.
    expect(bg).toBe(`radial-gradient(circle at 50% 40%, ${teamInk(open.story.primaryColor).background} 0%, var(--surface) 78%)`);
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

  it("skips name suffixes: Gary Payton II is GP, Kelly Oubre Jr. is KO", () => {
    const { unmount } = render(<StoryCard {...art({ playerName: "Gary Payton II", jerseyNumber: null })} />);
    expect(screen.getByTestId("art-disc")).toHaveTextContent("GP");
    unmount();
    render(<StoryCard {...art({ playerName: "Kelly Oubre Jr.", jerseyNumber: null })} />);
    expect(screen.getByTestId("art-disc")).toHaveTextContent("KO");
  });

  it("a new headshot URL gets a fresh try after the last one broke", () => {
    const { container, rerender } = render(<StoryCard {...art({ headshotUrl: "https://example.test/a.png" })} />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    rerender(<StoryCard {...art({ headshotUrl: "https://example.test/b.png" })} />);
    expect(container.querySelector("img")).not.toBeNull();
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

describe("name band without a position (STO-16: players has no position column yet)", () => {
  it("shows the team alone, with no dangling separator", () => {
    const { container } = render(<StoryCard state="open" story={{ ...STORY_NO_POS }} stakeCents={500} />);
    expect(container.querySelector('[data-testid="name-band"]')?.textContent).toContain("BOS");
    expect(container.querySelector('[data-testid="name-band"]')?.textContent).not.toContain("·");
  });
});
