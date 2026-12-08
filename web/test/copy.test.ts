import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs script, shared with CI
import { findBannedCopy } from "../scripts/check-copy.mjs";

describe("check-copy", () => {
  function project(files: Record<string, string>) {
    const root = mkdtempSync(join(tmpdir(), "copy-"));
    for (const dir of ["app", "components", "lib"]) mkdirSync(join(root, dir), { recursive: true });
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(join(root, dirname(path)), { recursive: true });
      writeFileSync(join(root, path), body);
    }
    return root;
  }

  it("passes on the real tree", () => {
    expect(findBannedCopy(".")).toEqual([]);
  });

  it("flags banned words in JSX text, strings and templates, with file and line", () => {
    const root = project({
      "components/A.tsx": 'export const A = () => <p>Place a bet</p>;\nconst t = "Your deck is ready";',
      "lib/b.ts": "export const msg = (n: number) => `${n} odds today`;\nexport const e = \"Something went wrong\";",
    });
    expect(findBannedCopy(root)).toEqual([
      'components/A.tsx:1: "bet"',
      'components/A.tsx:2: "deck"',
      'lib/b.ts:1: "odds"',
      'lib/b.ts:2: "Something went wrong"',
    ]);
  });

  it("ignores code names, comments, import paths and ids", () => {
    const root = project({
      "components/A.tsx": [
        'import { loadDeck } from "@/lib/load-deck";',
        "// the deck holds every card",
        "const deck = loadDeck();",
        'const channel = "deck-markets";',
        "export const A = () => <p>Today's storylines</p>;",
      ].join("\n"),
    });
    expect(findBannedCopy(root)).toEqual([]);
  });

  it("still flags one-word copy with capitals, slashes or punctuation", () => {
    const root = project({
      "components/A.tsx": [
        'const a = "Cash-out";',
        'const b = "over/under";',
        'const c = "Odds:";',
        "export const A = () => <p>Bet.</p>;",
        'const d = "Just play money";',
      ].join("\n"),
    });
    expect(findBannedCopy(root)).toEqual([
      'components/A.tsx:1: "Cash"',
      'components/A.tsx:2: "over/under"',
      'components/A.tsx:3: "Odds"',
      'components/A.tsx:4: "Bet"',
      'components/A.tsx:5: "play money"',
    ]);
  });

  it("skips the dev catalog", () => {
    const root = project({ "app/dev/components/Catalog.tsx": "export const C = () => <p>deck</p>;" });
    expect(findBannedCopy(root)).toEqual([]);
  });
});
