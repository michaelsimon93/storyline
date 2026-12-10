import type { MetadataRoute } from "next";
import { BG_COLOR } from "@/lib/brand-colors";
import { APP_DESCRIPTION } from "@/lib/copy";

// Installable PWA (STO-15). The icons are the brand book, written by scripts/build-icons.mjs (STO-229).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Storyline",
    short_name: "Storyline",
    description: APP_DESCRIPTION,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: BG_COLOR,
    theme_color: BG_COLOR,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
