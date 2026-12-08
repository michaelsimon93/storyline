import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PickRow, type PickRowKind } from "@/components/storyline/PickRow";

const base = { playerName: "Jayson Tatum", lineLabel: "25+ PTS", side: "yes", priceCents: 58, stakeCents: 500, teamColor: "#007A33" } as const;
const text = (k: PickRowKind, extra = {}) => {
  const { container } = render(<ul><PickRow {...base} kind={k} {...extra} /></ul>);
  return container.textContent!;
};

describe("PickRow (design.md §6)", () => {
  it.each<[PickRowKind, object, string[]]>([
    ["live", { timeLabel: "Q3", liveStat: "18 PTS so far" }, ["Live · Q3", "18 PTS so far"]],
    ["live", { nowCents: 71 }, ["Live", "now 71%"]],
    ["upcoming", { timeLabel: "7:30 PM" }, ["7:30 PM", "pays $8.62"]],
    ["result-pending", {}, ["Result pending"]],
    ["won", {}, ["Won", "$8.62 paid"]],
    ["lost", {}, ["Lost", "$5.00"]],
    ["ruled-out", {}, ["Ruled out", "$5 back when the game settles"]],
    ["ruled-out", { refunded: true }, ["Ruled out", "Refunded"]],
    ["didnt-play", {}, ["Didn't play", "Refunded"]],
  ])("%s shows its words, never color alone", (kind, extra, words) => {
    const t = text(kind, extra);
    words.forEach((w) => expect(t).toContain(w));
  });

  it("a ruled-out pick doesn't say refunded until the market voids", () => {
    expect(text("ruled-out")).not.toContain("Refunded");
  });

  it("shows the pick's line, side and price", () => {
    render(<ul><PickRow {...base} kind="won" /></ul>);
    expect(screen.getByText("25+ PTS · YES at 58%")).toBeInTheDocument();
  });
});
