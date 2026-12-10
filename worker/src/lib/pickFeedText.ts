// The Discord pick feed's message (STO-57): one line per pick, newest last.
// Shows the display name only: never the anonymous user id, which is the user's only credential in v1.

export interface FeedPick {
  displayName: string;
  /** The market's title, e.g. "Anthony Black: 25+ points". */
  title: string;
  side: "yes" | "no";
  priceCents: number;
  stakeCents: number;
  /** The wallet balance right after this pick. */
  balanceAfterCents: number;
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Display names and titles are free text: escape Discord markdown so a name can't restyle or hide the line. */
export const escapeMarkdown = (s: string) => s.replace(/[\\*_~`|>#\[\]()-]/g, "\\$&");

/** Kalshi titles have no length limit; cut long ones so a full batch always fits one Discord message. */
const MAX_TITLE = 80;
const shortTitle = (t: string) => (t.length > MAX_TITLE ? `${t.slice(0, MAX_TITLE - 1)}…` : t);

export function pickLine(p: FeedPick): string {
  return `**${escapeMarkdown(p.displayName)}** picked **${p.side === "yes" ? "Yes" : "No"}** at ${p.priceCents}% · ` +
    `${escapeMarkdown(shortTitle(p.title))} · ${money(p.stakeCents)} → balance ${money(p.balanceAfterCents)}`;
}

/** One message for a batch of picks. pick_feed_max_per_post's max_value (10) keeps a worst-case batch under Discord's 2,000 characters (tested). */
export function pickFeedText(picks: FeedPick[]): string {
  return picks.map(pickLine).join("\n");
}
