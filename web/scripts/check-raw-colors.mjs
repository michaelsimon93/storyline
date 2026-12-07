// Fails if a raw color code (hex, rgb(), hsl()) appears outside the allowlist (STO-42, design.md §2).
// Run from web/: node scripts/check-raw-colors.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Files allowed to hold raw colors.
// app/dev/components/sample-data.ts holds real team colors for the dev catalog only (STO-43).
export const ALLOWLIST = ["app/tokens.css", "lib/brand-colors.ts", "app/dev/components/sample-data.ts"];
const SCAN_DIRS = ["app", "components", "lib"];
const EXTENSIONS = /\.(css|tsx?|mjs|json)$/;
const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|(?<![A-Za-z])(?:rgba?|hsla?|oklch|oklab|hwb)\(/g;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (EXTENSIONS.test(name)) yield path;
  }
}

export function findRawColors(root = ".") {
  const hits = [];
  for (const dir of SCAN_DIRS) {
    for (const file of walk(join(root, dir))) {
      const rel = relative(root, file).split(sep).join("/");
      if (ALLOWLIST.includes(rel)) continue;
      readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        for (const m of line.matchAll(RAW_COLOR)) hits.push(`${rel}:${i + 1}: ${m[0]}`);
      });
    }
  }
  return hits;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hits = findRawColors();
  if (hits.length) {
    console.error("Raw color codes found. Use a token from app/tokens.css (design.md §2):\n" + hits.join("\n"));
    process.exit(1);
  }
  console.log("No raw colors outside the allowlist.");
}
