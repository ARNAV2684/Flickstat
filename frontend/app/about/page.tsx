import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "About Us | FlickStat",
  description:
    "Meet the team behind FlickStat — three football fans building the data storytelling platform they always wanted.",
  openGraph: {
    title: "About Us | FlickStat",
    description:
      "Meet the team behind FlickStat — three football fans building the data storytelling platform they always wanted.",
  },
};

/* ── Creator card ──────────────────────────────────── */
function CreatorCard({
  name,
  role,
  bio,
  initial,
}: {
  name: string;
  role: string;
  bio: string;
  initial: string;
}) {
  return (
    <div className="group relative rounded-[var(--radius-card)] border border-text-primary/[0.05] bg-text-primary/[0.02] overflow-hidden">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.025] to-transparent pointer-events-none" />

      <div className="relative p-5">
        <div className="flex items-start gap-4">
          {/* Photo placeholder — replace src with real photos later */}
          <div className="w-16 h-16 shrink-0 rounded-xl bg-bg-elevated dark:bg-greys-700 border border-text-primary/[0.06] flex items-center justify-center overflow-hidden">
            {/* TODO: Replace with <img> once profile photos are provided */}
            {/* text-xl + tracking-tight: chosen to fit 2-letter initials
                (e.g. "MA", "AG", "VN") comfortably in the 64px box without
                looking cramped at 24px+. */}
            <span className="text-xl font-black tracking-tight text-orange-300 dark:text-orange-500/60">
              {initial}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-text-primary text-base font-bold tracking-tight">
              {name}
            </h3>
            <p className="text-orange-500 text-xs font-medium mt-0.5">{role}</p>
            <p className="text-text-muted text-xs leading-relaxed mt-2">
              {bio}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Page ───────────────────────────────────────────── */
export default function AboutPage() {
  return (
    <div className="min-h-screen relative">
      {/* Ambient accent glow */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(to bottom, #FF4F3812 0%, #FF4F3806 40%, transparent 70%)",
        }}
      />

      <div className="relative max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto px-4 md:px-8 py-4">
        {/* Back */}
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-text-muted text-sm mb-6 hover:text-orange-500 transition-colors"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            className="shrink-0"
          >
            <path
              d="M10 12L6 8L10 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back
        </Link>

        {/* Hero */}
        <div className="mb-10">
          <div className="flex items-center gap-1.5 mb-3">
            <span className="text-orange-500 font-black text-2xl tracking-tight">
              flick
            </span>
            <span className="text-text-primary font-black text-2xl tracking-tight -ml-1.5">
              stat
            </span>
          </div>
          <h1 className="text-text-primary text-xl font-bold tracking-tight leading-snug">
            Stats that hit different.
          </h1>
          <p className="text-text-secondary text-sm leading-relaxed mt-3 max-w-[380px]">
            We&apos;re a small team of football obsessives who got tired of
            staring at spreadsheets when all we wanted was to <em>feel</em> the
            data.
          </p>
        </div>

        {/* The story */}
        <section className="mb-10">
          <h2 className="text-text-primary text-sm font-bold uppercase tracking-wider mb-4">
            Why we built this
          </h2>
          <div className="space-y-4 text-text-secondary text-sm leading-relaxed">
            <p>
              We grew up arguing over football stats at lunch breaks, poring
              over xG charts at 2 a.m., and wishing someone would make the
              data actually <em>tell a story</em>. Every platform we found
              gave us tables, numbers, and CSV exports &mdash; useful, sure,
              but soulless.
            </p>
            <p>
              Nobody was doing what we wanted: taking raw match data and
              turning it into something you <em>feel</em> &mdash; shot maps
              that show a striker&apos;s season arc, heatmaps that reveal a
              midfielder&apos;s engine, pass networks that expose a
              team&apos;s DNA. The kind of visuals that end debates in group
              chats and make your mates go &ldquo;where did you find
              that?&rdquo;
            </p>
            <p>
              So we decided to build it ourselves. FlickStat pulls data from
              multiple professional sources, stitches it together through a
              custom enrichment pipeline, and presents it through interactive
              visualisations designed for mobile-first consumption. No
              paywalls, no clutter &mdash; just beautiful football data
              storytelling.
            </p>
            <p>
              We&apos;re three university students who care way too much
              about both football and clean UI. This started as a passion
              project and it still is one. Every pixel, every data point,
              every animation is crafted by us.
            </p>
          </div>
        </section>

        {/* Creators */}
        <section className="mb-10">
          <h2 className="text-text-primary text-sm font-bold uppercase tracking-wider mb-4">
            The team
          </h2>
          <div className="space-y-3">
            <CreatorCard
              name="Mohammed Azeem"
              role="Co-Founder & Product Lead"
              bio="The football nerd who's obsessed with every detail of the game and every decision that shapes the product. Believes stats should spark joy, not just fill tables. Probably rethinking a card layout right now."
              initial="MA"
            />
            <CreatorCard
              name="Arnav Gupta"
              role="Co-Founder & Backend Engineer"
              bio="Carries the entire backend on his shoulders — data pipelines, scraper infrastructure, the lot. Makes sure every stat reaches the frontend in one piece. If a number is wrong, he takes it personally."
              initial="AG"
            />
            <CreatorCard
              name="Vedant Narang"
              role="Co-Founder & Frontend Engineer"
              bio="Turns data and designs into the interactive experience you see on screen. Responsible for making shot maps feel smooth and heatmaps look gorgeous on any device."
              initial="VN"
            />
          </div>
        </section>

        {/* Data accuracy pledge */}
        <section className="mb-8">
          <h2 className="text-text-primary text-sm font-bold uppercase tracking-wider mb-4">
            Data accuracy
          </h2>
          <div className="rounded-[var(--radius-card)] border border-text-primary/[0.05] bg-text-primary/[0.02] p-5">
            <p className="text-text-secondary text-sm leading-relaxed">
              We aggregate data from Transfermarkt, WhoScored, Understat, BSD
              and TheSportsDB through automated pipelines with multiple
              validation layers. But football data is messy &mdash; name
              mismatches, late corrections, and source disagreements happen.
            </p>
            <p className="text-text-secondary text-sm leading-relaxed mt-3">
              If you spot anything that looks off &mdash; a wrong stat, a
              misattributed goal, or a missing player photo &mdash; we
              genuinely want to hear about it. Every correction makes
              FlickStat better for everyone.
            </p>
            <a
              href="mailto:flickstat@gmail.com?subject=Data%20Correction%20%E2%80%93%20FlickStat&body=Hi%20FlickStat%20team%2C%0A%0AI%20noticed%20a%20data%20issue%3A%0A%0APlayer%2FMatch%3A%0AWhat%E2%80%99s%20wrong%3A%0AWhat%20it%20should%20be%3A%0A%0AThanks!"
              className="inline-flex items-center gap-2 mt-4 px-4 py-2 rounded-[var(--radius-badge)] bg-orange-50 dark:bg-orange-500/10 text-orange-500 text-sm font-medium hover:bg-orange-100 dark:hover:bg-orange-500/20 transition-colors"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                className="shrink-0"
              >
                <path
                  d="M2 4l6 4.5L14 4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <rect
                  x="2"
                  y="3"
                  width="12"
                  height="10"
                  rx="1.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                />
              </svg>
              Report a data issue
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
