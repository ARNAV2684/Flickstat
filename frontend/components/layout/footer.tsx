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
  "inline-flex py-1.5 text-body-medium text-greys-300 transition-colors hover:text-orange-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-500";

const footerHeadingClass = "mb-1.5 text-label-medium text-greys-50";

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

      <div className="relative z-20 mx-auto grid max-w-400 gap-8 px-6 pt-10 sm:grid-cols-[1fr_auto] sm:gap-x-8 lg:px-14 lg:pt-12">
        <div>
          <p className="font-(family-name:--font-outfit) text-4xl font-bold leading-none tracking-tight lg:text-5xl">
            <span className="text-orange-500">flick</span>stat
          </p>
          <p className="mt-3 text-body-large text-greys-400">
            Stats that hit different.
          </p>
        </div>

        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 lg:gap-x-24">
          <div>
            <h2 className={footerHeadingClass}>Flickstat</h2>
            <ul>
              <li>
                <Link href="/about" className={footerLinkClass}>About Us</Link>
              </li>
              <li>
                <Link href="/privacy" className={footerLinkClass}>Privacy Policy</Link>
              </li>
              <li>
                <Link href="/terms" className={footerLinkClass}>Terms of Service</Link>
              </li>
              <li>
                <Link href="/developers" className={footerLinkClass}>API and Connector</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className={footerHeadingClass}>Support</h2>
            <ul>
              <li>
                <ContactButton className={footerLinkClass} />
              </li>
              <li>
                <a
                  href="mailto:flickstat@gmail.com?subject=Data%20Correction%20%E2%80%93%20FlickStat&body=Hi%20FlickStat%20team%2C%0A%0AI%20noticed%20a%20data%20issue%3A%0A%0APlayer%2FMatch%3A%0AWhat%E2%80%99s%20wrong%3A%0AWhat%20it%20should%20be%3A%0A%0AThanks!"
                  className={footerLinkClass}
                >
                  Report a Data Issue
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </div>

      <div aria-hidden="true" className="mx-auto mt-8 max-w-400 px-4 lg:mt-[3vw] lg:px-8">
        <TextHoverEffect text="flickstat" fontClassName={`${wordmarkFont.className} font-semibold`} />
      </div>

      {/* Room for the pitch under the wordmark. */}
      <div className="h-[clamp(2rem,5vw,5rem)]" />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 [mask-image:url(/footer-floodlight-mask.svg)] [mask-position:80%_bottom] [mask-repeat:no-repeat] [mask-size:cover] md:[mask-position:center_72%]"
      >
        <Image src="/footer-football-night.webp" alt="" fill sizes="100vw" className={stadiumCrop} />
      </div>

      <div className="relative z-20 border-t border-greys-700/60 bg-greys-950/80">
        <div className="mx-auto flex max-w-400 flex-col gap-1 px-6 py-4 text-body-small text-greys-300 sm:text-body-medium md:flex-row md:justify-between lg:px-14">
          <p>&copy; 2026 FlickStat</p>
          <p className="text-greys-500">Data from Transfermarkt, WhoScored, Understat, BSD &amp; TheSportsDB</p>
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
