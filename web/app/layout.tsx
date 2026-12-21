import type { Metadata, Viewport } from "next";
import { Analytics } from "@/components/Analytics";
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
        {/* Why (STO-179): cookie-free page views, visitors, referrers and devices in Vercel → Analytics. It only sees
            the URL, with the query string stripped (share links carry ?ref=<user id>); no ID or display name is sent. */}
        <Analytics />
      </body>
    </html>
  );
}
