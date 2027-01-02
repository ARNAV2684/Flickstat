import type { Metadata, Viewport } from "next";
import { Outfit, Geist, Space_Grotesk, DM_Sans } from "next/font/google";
import { Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { Header } from "@/components/layout/header";
import { WcFixturesTicker } from "@/components/wc/wc-fixtures-ticker";
import { SiteTicker } from "@/components/layout/site-ticker";
import { Footer } from "@/components/layout/footer";
import { BottomNav } from "@/components/layout/bottom-nav";
import { PwaInstallBanner } from "@/components/layout/pwa-install-banner";
import { LoginPromptGate } from "@/components/auth/login-prompt-gate";
import { PolicyNoticeGate } from "@/components/legal/policy-notice-gate";
import { Suspense } from "react";
import { HubChromeProvider } from "@/lib/home/hub-chrome";
import { MobileLeaguePill } from "@/components/layout/mobile-league-pill";
import { LeagueSwitchLoader } from "@/components/layout/league-switch-loader";
// import { CustomCursor } from "@/components/ui/custom-cursor";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { cn } from "@/lib/utils";
import { ChromeGate } from "@/components/layout/chrome-gate";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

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

/* The typography system's display and body faces (the `text-*` presets in
   globals.css; Geist Mono above is its data face). No `weight`: both are
   variable fonts, so one file covers every weight the presets use (Space
   Grotesk 600–700, DM Sans 400–700).

   The login prompt uses Space Grotesk for headings and DM Sans for its form. */
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.flickstat.com"),
  title: "FlickStat — Stats that hit different.",
  description:
    "Shot maps, xG, heatmaps, Flickstat Grades and match analysis for the Premier League and La Liga.",
  manifest: "/manifest.json",
  icons: {
    // Google Search needs a /favicon.ico at the site root AND an icon
    // whose dimensions are a multiple of 48px. Previously we only shipped
    // icon.png (1000x1000 — not a 48-multiple), and /favicon.ico 404'd,
    // so Google fell back to a generic placeholder in search results.
    // app/favicon.ico is auto-served at /favicon.ico by Next 16.
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48", type: "image/vnd.microsoft.icon" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: "/icon.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FlickStat",
  },
  // The link preview for every page that doesn't set its own `openGraph`.
  // The picture is app/opengraph-image.png, drawn from docs/design/share-cards.
  openGraph: {
    title: "FlickStat — Premier League & La Liga Analytics",
    description:
      "Shot maps, xG, heatmaps, Flickstat Grades and match analysis for the Premier League and La Liga.",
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
    <html
      lang="en"
      className={cn(
        "h-full",
        outfit.variable,
        geistMono.variable,
        "font-sans",
        geist.variable,
        spaceGrotesk.variable,
        dmSans.variable,
      )}
      // Some browser extensions (screen-recorder/step-recorder tools) inject
      // attributes like `data-scribe-recorder-ready` onto <html> before React
      // hydrates, which trips React's hydration-mismatch warning. That's not
      // a real SSR/client mismatch in our markup — just an extension mutating
      // the DOM ahead of hydration — so we suppress warnings on this element only.
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        {/* PWA install-prompt early capture. Chrome fires `beforeinstallprompt`
            ONCE per page load, and on fast loads it lands before React has
            hydrated — so a listener registered inside a component's useEffect
            (PwaInstallBanner) misses it and the one-tap "Install App" button
            silently degrades to the manual add-to-home-screen instructions.
            This inline script runs during HTML parsing, guaranteed ahead of
            both the event and hydration: stash the event on window and relay
            a custom event so the banner can pick it up whenever it mounts.
            preventDefault() also suppresses Chrome's own mini-infobar — our
            banner is the single install UI. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.addEventListener('beforeinstallprompt', function(e) {
                e.preventDefault();
                window.__flickstatPWAPrompt = e;
                window.dispatchEvent(new Event('flickstat:pwa-prompt'));
              });
              window.addEventListener('appinstalled', function() {
                window.__flickstatPWAPrompt = null;
              });
            `,
          }}
        />
        {/* Google AdSense — site verification + ad serving. Server-rendered so
            Google's crawler sees it without executing JS. */}
        {/* Not on /embed/*: an embedded card sits inside someone else's page,
            and auto ads must never land in it. See ChromeGate. */}
        <ChromeGate>
          <script
            async
            src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3138525107521336"
            crossOrigin="anonymous"
          />
        </ChromeGate>
        {/* System preference by default (enableSystem); once a visitor picks
            a theme via the header toggle it's persisted (localStorage) and
            wins over the system preference from then on. */}
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          {/* League hub state lives here, above every page, because pages
              are hidden rather than unmounted on navigation and a league
              switch is a navigation — see lib/home/hub-chrome.tsx. It wraps
              the header and bottom chrome too: the docked league chip and
              the mobile league pill will read from it. */}
          <HubChromeProvider>
            {/* One shared sticky wrapper for the ticker+header pair, instead of
                each sticking itself at a hardcoded offset (header was
                `top: var(--spacing-wc-ticker)`, assuming the ticker always
                renders at that fixed height). WcFixturesTicker returns null
                once there are no more upcoming fixtures (true right now — the
                tournament's over) — with the old hardcoded offset, the header
                still stuck 40px down, leaving a dead gap the hero content
                scrolled up through. A single sticky wrapper containing both in
                normal flow has no such assumption: its height is just
                "however tall its content is right now", 0 or 40px either way.

                `data-sticky-chrome` is read by the league hub switcher
                (components/home/league-switcher.tsx), which docks into the
                header when its top edge passes this wrapper's bottom — so it
                measures the height here rather than assuming one.

                The `before:` block covers the iPhone status bar strip. In the
                installed app (`black-translucent` above, no `viewportFit:
                "cover"`) iOS sticks this wrapper BELOW the status bar but
                still paints the page behind it, so content scrolled past the
                header showed around the clock. env(safe-area-inset-top) is 0
                in that mode, so the block has a fixed height, taller than any
                status bar; the extra is off-screen. It is absolute, so the
                height measured through `data-sticky-chrome` is unchanged. */}
            {/* Everything wrapped in ChromeGate is left out of the embeddable
                cards (/embed/*): they show the card and nothing else. */}
            <ChromeGate>
              <div
                className="sticky top-0 z-50 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-25 before:bg-bg-primary"
                data-sticky-chrome=""
              >
                <SiteTicker wc={<WcFixturesTicker />} />
                <Header />
              </div>
            </ChromeGate>
            <main className="flex-1 pb-[var(--spacing-bottom-nav)] md:pb-0">
              {children}
              <ChromeGate>
                <Footer />
              </ChromeGate>
            </main>
            <ChromeGate>
              <BottomNav />
              {/* Phones, league hubs only: the floating league switcher. */}
              <MobileLeaguePill />
              {/* League hubs only: full-screen loader while a league switch is
                  in flight (below the header on desktop; everything but the
                  pill on phones). */}
              <LeagueSwitchLoader />
              <PwaInstallBanner />
              {/* Sign-in prompt for signed-out visitors, timed by page views —
                  see lib/login-prompt/rules.ts. Reads cookies, hence Suspense. */}
              <Suspense fallback={null}>
                <LoginPromptGate />
              </Suspense>
              {/* Asks signed-in users to accept the current policies — see
                  lib/policies.ts. Reads cookies, hence Suspense. */}
              <Suspense fallback={null}>
                <PolicyNoticeGate />
              </Suspense>
            </ChromeGate>
          </HubChromeProvider>
        </ThemeProvider>
        {/* <CustomCursor /> */}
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
