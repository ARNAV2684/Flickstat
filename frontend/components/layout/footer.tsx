import Link from "next/link";
import { ContactButton } from "./contact-modal";

export function Footer() {
  return (
    <footer className="relative mt-12 border-t border-text-primary/[0.04]">
      {/* Subtle gradient top edge */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-orange-100 dark:via-orange-500/20 to-transparent" />

      <div className="max-w-lg md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 md:px-8 py-8">
        <div className="md:flex md:justify-between md:gap-12">
          {/* Brand + tagline */}
          <div className="md:flex-1">
            <div className="flex items-center gap-1.5 mb-4">
              <span className="text-orange-500 font-black text-sm tracking-tight">
                flick
              </span>
              <span className="text-text-primary font-black text-sm tracking-tight -ml-1.5">
                stat
              </span>
            </div>
            <p className="text-text-muted text-xs leading-relaxed max-w-[280px]">
              Stats that hit different. Advanced Premier League data
              visualisations and storytelling.
            </p>
          </div>

          {/* Links + correction */}
          <div className="md:flex-1">
            {/* Links row */}
            <div className="flex flex-wrap gap-x-6 gap-y-2 mt-6 md:mt-0">
              <Link
                href="/about"
                className="text-text-secondary text-xs hover:text-orange-500 transition-colors"
              >
                About Us
              </Link>
              <Link
                href="/privacy"
                className="text-text-secondary text-xs hover:text-orange-500 transition-colors"
              >
                Privacy Policy
              </Link>
              <a
                href="mailto:flickstat@gmail.com?subject=Data%20Correction%20%E2%80%93%20FlickStat&body=Hi%20FlickStat%20team%2C%0A%0AI%20noticed%20a%20data%20issue%3A%0A%0APlayer%2FMatch%3A%0AWhat%E2%80%99s%20wrong%3A%0AWhat%20it%20should%20be%3A%0A%0AThanks!"
                className="text-text-secondary text-xs hover:text-orange-500 transition-colors"
              >
                Report a Data Issue
              </a>
              <ContactButton className="text-text-secondary text-xs hover:text-orange-500 transition-colors" />
            </div>

            {/* Data correction callout */}
            <div className="mt-6 p-3 rounded-[var(--radius-card)] bg-text-primary/[0.02] border border-text-primary/[0.04]">
              <p className="text-text-secondary text-[11px] leading-relaxed">
                Spotted a mistake? We take data accuracy seriously.
                If you find any discrepancies in player stats, match data, or profiles,{" "}
                <a
                  href="mailto:flickstat@gmail.com?subject=Data%20Correction%20%E2%80%93%20FlickStat&body=Hi%20FlickStat%20team%2C%0A%0AI%20noticed%20a%20data%20issue%3A%0A%0APlayer%2FMatch%3A%0AWhat%E2%80%99s%20wrong%3A%0AWhat%20it%20should%20be%3A%0A%0AThanks!"
                  className="text-orange-500 hover:underline"
                >
                  let us know
                </a>{" "}
                and we&apos;ll fix it.
              </p>
            </div>
          </div>
        </div>

        {/* Source attribution */}
        <div className="mt-6 pt-4 border-t border-text-primary/[0.03]">
          <p className="font-mono text-[8px] text-text-primary/[0.08] tracking-[1.5px] uppercase">
            Data sourced from Transfermarkt, WhoScored, Understat, BSD &amp; TheSportsDB
          </p>
          <p className="font-mono text-[7px] text-text-primary/[0.06] tracking-[1px] mt-1.5">
            &copy; 2026 FlickStat. Not affiliated with the Premier League.
          </p>
        </div>
      </div>
      {/* A TRAP FOR SCRAPERS, NOT A LINK FOR PEOPLE. Hidden, out of the tab
          order, hidden from screen readers, marked nofollow, and disallowed in
          robots.txt, so no person, search engine or well-behaved crawler ever
          requests it. Anything that does is a script following every href on
          the page, and the firewall blocks its IP for an hour (see
          docs/BOT_PROTECTION.md). Never point a real link at this path. */}
      <Link
        href="/stats-export"
        prefetch={false}
        rel="nofollow"
        tabIndex={-1}
        aria-hidden="true"
        className="hidden"
      >
        Full stats export
      </Link>
    </footer>
  );
}
