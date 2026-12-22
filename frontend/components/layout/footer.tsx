import Image from "next/image";
import Link from "next/link";
import { Outfit } from "next/font/google";
import { ContactButton } from "./contact-modal";
import { TextHoverEffect } from "../ui/text-hover-effect";

// A static single-weight Outfit just for the outlined wordmark. The site-wide
// Outfit is the variable font, whose overlapping contours show up as stray
// lines inside the "k" and "a" once the letters are drawn as outlines.
const wordmarkFont = Outfit({ weight: "600", subsets: ["latin"], display: "swap" });

const stadiumCrop = "object-cover object-[80%_bottom] md:object-[center_72%]";

const footerLinkClass =
  "inline-flex py-1.5 text-sm text-greys-300 transition-colors hover:text-orange-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-500 lg:text-base";

const footerHeadingClass = "mb-1.5 text-sm font-semibold text-greys-50 lg:text-base";

export function Footer() {
  return (
    <footer className="relative isolate mt-12 overflow-hidden border-t border-greys-800 bg-greys-950 text-greys-50">
      {/* The stadium photo sits behind the whole footer; the text rides on its dark sky. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <Image
          src="/footer-football-night.webp"
          alt=""
          fill
          sizes="100vw"
          className={stadiumCrop}
        />
        <div className="absolute inset-x-0 top-0 h-24 bg-linear-to-b from-greys-950 to-transparent" />
      </div>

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
            <p className="text-text-muted text-body-small max-w-[280px]">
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
                className="text-text-secondary text-body-small hover:text-orange-500 transition-colors"
              >
                About Us
              </Link>
              <Link
                href="/privacy"
                className="text-text-secondary text-body-small hover:text-orange-500 transition-colors"
              >
                Privacy Policy
              </Link>
              <a
                href="mailto:flickstat@gmail.com?subject=Data%20Correction%20%E2%80%93%20FlickStat&body=Hi%20FlickStat%20team%2C%0A%0AI%20noticed%20a%20data%20issue%3A%0A%0APlayer%2FMatch%3A%0AWhat%E2%80%99s%20wrong%3A%0AWhat%20it%20should%20be%3A%0A%0AThanks!"
                className="text-text-secondary text-body-small hover:text-orange-500 transition-colors"
              >
                Report a Data Issue
              </a>
              <ContactButton className="text-text-secondary text-body-small hover:text-orange-500 transition-colors" />
            </div>

            {/* Data correction callout */}
            <div className="mt-6 p-3 rounded-[var(--radius-card)] bg-text-primary/[0.02] border border-text-primary/[0.04]">
              <p className="text-text-secondary text-body-small">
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
          <p className="text-eyebrow text-text-primary/[0.08]">
            Data sourced from Transfermarkt, WhoScored, Understat, BSD &amp; TheSportsDB
          </p>
          <p className="text-eyebrow text-text-primary/[0.06] mt-1.5">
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
