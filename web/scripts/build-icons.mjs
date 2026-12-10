// Builds the app icons from the brand book (STO-229, design.md §2): the favicon (app/icon.svg), the
// apple-touch-icon (app/apple-icon.png, also what iMessage shows for a link with no og:image) and the PWA icons.
// Run after changing the mark or a color: npm run icons (from web/)
// Why a script: hand-made PNGs drift from the brand (the STO-15 placeholder bolt outlived the Dec 8 book).
// Colors come from app/tokens.css, so this file holds no hex. sharp ships with Next, so no extra dependency.
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

process.chdir(new URL("..", import.meta.url).pathname); // paths below are relative to web/, wherever this runs from

const tokens = readFileSync("app/tokens.css", "utf8");
const token = (name) => {
  const m = tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`--${name} not found in app/tokens.css`);
  return m[1];
};
const BG = token("bg");
const GOLD = token("reward");

// Lucide book-open, the same paths and stroke as components/storyline/Wordmark.tsx. Its box is x 2..22, y 3..21 on a 24 grid.
const BOOK = `<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>`;

/** The book centered on a square of `--bg`, `scale` = the book's width as a share of the square. */
function iconSvg({ scale, radius = 0 }) {
  const size = 512;
  const unit = (size * scale) / 20; // the book is 20 units wide
  const x = (size - 20 * unit) / 2 - 2 * unit;
  const y = (size - 18 * unit) / 2 - 3 * unit;
  const r = (n) => +n.toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}">
<rect width="${size}" height="${size}" rx="${radius}" fill="${BG}"/>
<g transform="translate(${r(x)} ${r(y)}) scale(${r(unit)})" fill="none" stroke="${GOLD}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${BOOK}</g>
</svg>
`;
}

// Home screen and share icons: iOS and Android round the corners themselves. 56% keeps the whole book inside
// the maskable safe zone (a circle 80% wide), so one drawing serves every size. The margin is under 1px once the
// stroke is counted: raising the scale or the stroke clips the book on Android.
const full = Buffer.from(iconSvg({ scale: 0.56 }));
// The favicon is seen at 16-32px, so the book fills more of it and the tile rounds its own corners.
writeFileSync("app/icon.svg", iconSvg({ scale: 0.72, radius: 112 }));

const pngs = [
  ["app/apple-icon.png", 180],
  ["public/icons/icon-192.png", 192],
  ["public/icons/icon-512.png", 512],
  ["public/icons/icon-maskable-512.png", 512],
];
for (const [file, px] of pngs) await sharp(full).resize(px, px).png().toFile(file);
// favicon.ico for browsers and crawlers that ask for /favicon.ico and skip the SVG link. An ICO may hold PNGs:
// a 6-byte header, a 16-byte entry per image, then the images.
const favSizes = [16, 32, 48];
const favPngs = await Promise.all(favSizes.map((px) => sharp(Buffer.from(iconSvg({ scale: 0.72, radius: 112 }))).resize(px, px).png().toBuffer()));
const header = Buffer.alloc(6 + 16 * favSizes.length);
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(favSizes.length, 4);
let offset = header.length;
favSizes.forEach((px, i) => {
  const e = 6 + 16 * i;
  header.writeUInt8(px, e);
  header.writeUInt8(px, e + 1);
  header.writeUInt16LE(1, e + 4); // color planes
  header.writeUInt16LE(32, e + 6); // bits per pixel
  header.writeUInt32LE(favPngs[i].length, e + 8);
  header.writeUInt32LE(offset, e + 12);
  offset += favPngs[i].length;
});
writeFileSync("app/favicon.ico", Buffer.concat([header, ...favPngs]));

console.log(`Wrote app/icon.svg, app/favicon.ico and ${pngs.map(([f]) => f).join(", ")}`);
