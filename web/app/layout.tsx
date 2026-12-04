import type { Metadata, Viewport } from "next";
import { TabBar } from "@/components/TabBar";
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
        <main className="mx-auto max-w-md px-4 pt-[env(safe-area-inset-top)] pb-24">{children}</main>
        <TabBar />
        <Toaster />
      </body>
    </html>
  );
}
