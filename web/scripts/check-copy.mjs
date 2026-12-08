// Fails if user-facing text uses a banned word (design.md §5, STO-211).
// Only string literals and JSX text are checked, so code names like `deck` stay legal.
// Run from web/: node scripts/check-copy.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@babel/parser";

// The dev catalog shows sample data, not product copy.
export const ALLOWLIST_DIRS = ["app/dev/"];
const SCAN_DIRS = ["app", "components", "lib"];
const EXTENSIONS = /\.tsx?$/;
// design.md §5: storylines/stories, never deck/pack; prediction-market words, never betting words.
export const BANNED =
  /\b(decks?|packs?|bet|bets|betting|wagers?|odds|over\/under|parlays?|cash|play money|something went wrong)\b/i;

// Lowercase ids, keys and channel names ("deck-markets", "load_deck", "deck.cards") aren't shown to users.
// Capitals, a slash or trailing punctuation mean it could be copy ("Cash-out", "over/under", "Odds:").
const TOKEN_LIKE = /^[a-z0-9$]+(?:[-_.:][a-z0-9$]+)+$/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (EXTENSIONS.test(name)) yield path;
  }
}

// Strings that are module paths or JSX attribute keys, not text a user can see.
function isModuleSpecifier(node, parent) {
  if (!parent) return false;
  if (/^(Import|ExportNamed|ExportAll)Declaration$/.test(parent.type) && parent.source === node) return true;
  if (parent.type === "ImportExpression") return true;
  return parent.type === "CallExpression" && parent.callee.type === "Identifier" && parent.callee.name === "require";
}

function textOf(node) {
  if (node.type === "StringLiteral" || node.type === "JSXText") return node.value;
  if (node.type === "TemplateElement") return node.value.cooked ?? node.value.raw;
  return null;
}

export function findBannedCopy(root = ".") {
  const hits = [];
  for (const dir of SCAN_DIRS) {
    for (const file of walk(join(root, dir))) {
      const rel = relative(root, file).split(sep).join("/");
      if (ALLOWLIST_DIRS.some((d) => rel.startsWith(d))) continue;
      const ast = parse(readFileSync(file, "utf8"), {
        sourceType: "module",
        plugins: ["typescript", ...(rel.endsWith(".tsx") ? ["jsx"] : [])],
      });
      const visit = (node, parent) => {
        if (!node || typeof node.type !== "string") return;
        const text = textOf(node);
        if (text !== null && !isModuleSpecifier(node, parent) && !TOKEN_LIKE.test(text)) {
          const m = text.match(BANNED);
          if (m) hits.push(`${rel}:${node.loc.start.line}: "${m[0]}"`);
        }
        for (const [key, value] of Object.entries(node)) {
          if (key === "loc" || key === "leadingComments" || key === "trailingComments" || key === "innerComments") continue;
          if (Array.isArray(value)) value.forEach((child) => visit(child, node));
          else if (value && typeof value === "object") visit(value, node);
        }
      };
      visit(ast.program, null);
    }
  }
  return hits;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = findBannedCopy();
  if (hits.length) {
    console.error("Banned words in user-facing text (design.md §5):\n" + hits.join("\n"));
    process.exit(1);
  }
  console.log("No banned words in user-facing text.");
}
