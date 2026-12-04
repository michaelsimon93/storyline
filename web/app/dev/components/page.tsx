import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Catalog } from "./Catalog";

// Why: the catalog is a dev tool (STO-42). It 404s in production unless ENABLE_DEV_COMPONENTS=1 is set
// (e.g. on a Vercel preview), it's not linked from the app, and it's noindex.
export const metadata: Metadata = { title: "Components", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function DevComponentsPage() {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DEV_COMPONENTS !== "1") notFound();
  return <Catalog />;
}
