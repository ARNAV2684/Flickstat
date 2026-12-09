import Image from "next/image";
import Link from "next/link";
import { ContactButton } from "./contact-modal";

const footerLinkClass =
  "inline-flex py-1 text-sm text-greys-300 transition-colors hover:text-orange-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-orange-500";

export function Footer() {
  return (
    <footer className="mt-12 border-t border-greys-800 bg-greys-950 text-greys-50">
      <div className="mx-auto grid max-w-[100rem] gap-5 px-6 pt-6 sm:grid-cols-[1fr_auto] sm:gap-x-8 sm:pt-8 lg:px-12 lg:pt-10">
        <div>
          <p className="text-3xl font-black leading-none tracking-tight lg:text-4xl">
            <span className="text-orange-500">flick</span>stat
          </p>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-greys-300">
            Stats that hit different. Advanced Premier League data
            visualisations and storytelling.
          </p>
        </div>

        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-5 lg:gap-x-14">
          <div>
            <h2 className="mb-1 text-sm font-semibold">Flickstat</h2>
            <ul>
              <li>
                <Link href="/about" className={footerLinkClass}>About Us</Link>
              </li>
              <li>
                <Link href="/privacy" className={footerLinkClass}>Privacy Policy</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="mb-1 text-sm font-semibold">Support</h2>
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

      <div
        aria-hidden="true"
        className="pointer-events-none relative h-[clamp(9rem,22vw,20rem)] overflow-hidden"
      >
        <Image
          src="/footer-football-night.webp"
          alt=""
          fill
          sizes="100vw"
          className="object-cover object-[73%_bottom] md:object-[center_72%]"
        />
        <div className="absolute inset-x-0 top-0 h-1/3 bg-linear-to-b from-greys-950 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-1/5 bg-linear-to-t from-greys-950 to-transparent" />
        <div className="absolute inset-x-0 bottom-[17%] text-center text-[16vw] leading-[0.85] font-black tracking-[-0.07em] text-transparent opacity-65 [-webkit-text-stroke:1px_var(--color-greys-700)]">
          flickstat
        </div>
      </div>

      <div className="border-t border-greys-800">
        <div className="mx-auto flex max-w-[100rem] flex-col gap-1 px-6 py-3 text-xs leading-relaxed text-greys-400 md:flex-row md:justify-between lg:px-12">
          <p>&copy; 2026 FlickStat. Not affiliated with the Premier League.</p>
          <p className="text-greys-500">Data sourced from Transfermarkt, WhoScored, Understat, BSD &amp; TheSportsDB</p>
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
