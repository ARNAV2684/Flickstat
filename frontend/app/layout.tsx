import type { Metadata, Viewport } from "next";
import { Outfit } from "next/font/google";
import { Geist_Mono } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { BottomNav } from "@/components/layout/bottom-nav";
import { PwaInstallBanner } from "@/components/layout/pwa-install-banner";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const outfit = Outfit({
  subsets: ["latin"],
  variable: "--font-outfit",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.flickstat.com"),
  title: "FlickStat — Stats that hit different.",
  description:
    "Shot maps, xG analysis, heatmaps and advanced stats for the Premier League 2025/26 season.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.png",
    apple: "/icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FlickStat",
  },
  openGraph: {
    title: "FlickStat — Stats that hit different.",
    description: "Advanced EPL stats and visualizations.",
    type: "website",
  },
  verification: {
    google: "qVUKCKQde1j20wIoGRbyAjBY-4J7tRyWy8caVJX83QA",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#202020",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`h-full ${outfit.variable} ${geistMono.variable}`}>
      <body className="min-h-full flex flex-col">
        <Header />
        <main className="flex-1 pb-[var(--spacing-bottom-nav)] md:pb-0">
          {children}
          <Footer />
        </main>
        <BottomNav />
        <PwaInstallBanner />
        <Analytics />
        <SpeedInsights />
        {/* Service worker registration — production only.
            In dev the SW intercepts HMR/RSC requests and can return null
            on slow fetches, breaking the page. Any SW installed during a
            past dev session is proactively unregistered here. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                ${process.env.NODE_ENV === "production"
                  ? `window.addEventListener('load', function() {
                      navigator.serviceWorker.register('/sw.js');
                    });`
                  : `navigator.serviceWorker.getRegistrations().then(function(rs) {
                      rs.forEach(function(r) { r.unregister(); });
                    });`}
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
