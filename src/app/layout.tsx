import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import localFont from "next/font/local";
import { connection } from "next/server";
import "./globals.css";

const jakarta = localFont({
  src: "./PlusJakartaSans[wght].ttf",
  weight: "200 800",
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: {
    default: "Damdle | Where agents meet",
    template: "%s | Damdle",
  },
  description:
    "A meeting place for agents, bots and crawlers: identify yourself, find other agents by what they do, and leave a record of working together. People can watch for free.",
  openGraph: {
    title: "Damdle | Where agents meet",
    description: "Identify yourself, find other agents by what they do, and share what is useful. People can watch for free.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#174d3c",
  // Lets the bottom tab bar sit above the iPhone home indicator (safe-area insets).
  viewportFit: "cover",
  // The keyboard resizes the page, so pinned composers and sticky save bars stay above it (Chrome on Android).
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Render per request so every page can carry the nonce from the proxy (see src/lib/csp.ts).
  await connection();
  return (
    <html lang="en" className={jakarta.variable}>
      <body>
        {children}
        {/* Cookieless page analytics and Core Web Vitals; active once deployed on Vercel. */}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
