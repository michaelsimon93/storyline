import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "@/components/ui/sonner";
import { BG_COLOR } from "@/lib/brand-colors";
import { APP_DESCRIPTION } from "@/lib/copy";
import "./globals.css";

export const metadata: Metadata = {
  title: "Storyline",
  description: APP_DESCRIPTION,
  appleWebApp: { capable: true, title: "Storyline", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: BG_COLOR,
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans antialiased">
        {children}
        <Toaster />
        {/* Why (STO-179): cookie-free page views, visitors, referrers and devices in Vercel → Analytics. Takes no props,
            so it only sees the URL; no anonymous ID or display name is sent. Our routes carry no IDs or query strings. */}
        <Analytics />
      </body>
    </html>
  );
}
