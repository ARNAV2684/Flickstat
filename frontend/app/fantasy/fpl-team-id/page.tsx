import type { Metadata } from "next";
import Link from "next/link";
import { Check, ChevronDown, ShieldCheck, X } from "lucide-react";

/**
 * How to find an FPL team ID, and whether it is safe to hand over.
 *
 * Linked from under the team-ID box on /fantasy/connect and from the CTA on
 * the /fantasy pitch: the two places someone is asked for the number and may
 * not know where it lives, or may hesitate to give it.
 *
 * PUBLIC AND INDEXED, unlike the rest of /fantasy. It answers a question
 * people search for, and it is not behind the auth gate in `proxy.ts` — that
 * list matches `/fantasy/connect` and `/fantasy/team` by prefix, which this
 * path is not. Fully static: no session read, so no `<Suspense>` needed.
 *
 * The copy names FPL, which the /fantasy pitch deliberately does not. A guide
 * to finding an FPL number cannot avoid the name; the disclaimer at the foot
 * says we are not them.
 *
 * KEEP THE "COMMON MISTAKES" SECTION TRUE TO `extractManagerId` in
 * `lib/actions/fantasy.ts`: it accepts a whole pasted `/entry/<id>` link, so
 * pasting the URL is NOT a mistake here, and the copy says so.
 */

const TITLE = "How to find your FPL team ID (and is it safe to share?)";
const DESCRIPTION =
  "Where to find your Fantasy Premier League team ID on a computer or in the app, what the number does and doesn't reveal, and the mistakes that trip people up.";

export const metadata: Metadata = {
  title: `${TITLE} | FlickStat`,
  description: DESCRIPTION,
  alternates: { canonical: "/fantasy/fpl-team-id" },
  openGraph: { title: TITLE, description: DESCRIPTION },
};

/** Single source for the FAQ: rendered below and emitted as FAQPage JSON-LD. */
const FAQ: { q: string; a: string }[] = [
  {
    q: "What is an FPL team ID?",
    a: "A number FPL gives your team when you register it. It sits in the address of every page about your team, and it is how sites like this one look your squad up in FPL's public data.",
  },
  {
    q: "Is it safe to share my FPL team ID?",
    a: "Yes. It is an address, not a key. It shows what FPL already publishes about your team to anyone in your leagues: name, picks after each deadline, points and rank. It cannot sign in, make transfers, change your captain or reveal your email or password.",
  },
  {
    q: "Does my team ID change?",
    a: "Not during a season. When a new season starts and you register your team again, FPL gives you a new number, so update it here once you have re-registered.",
  },
  {
    q: "How do I find a rival's team ID?",
    a: "Open a mini-league you both play in and click their team name. Their ID is in the address in the same place as yours, straight after /entry/.",
  },
  {
    q: "Why does FlickStat ask for a team ID and not my FPL login?",
    a: "Because the ID is all it needs. Your squad is public, so we read it with the number alone. We never ask for, see or store your FPL email or password.",
  },
  {
    q: "It says no team was found. What's wrong?",
    a: "Usually the number came from a /leagues/ link, so it is a mini-league ID rather than a team ID. Copy it again from your Points page, where the address contains /entry/.",
  },
];

export default function FplTeamIdPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };

  return (
    <main className="mx-auto max-w-lg px-4 py-14 md:max-w-2xl md:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* ── Hero ─────────────────────────────────────────── */}
      <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-[2.5px] text-orange-300 dark:text-orange-500/80">
        Fantasy · Guide
      </p>
      <h1 className="mb-3 text-[28px] font-black leading-tight tracking-tight text-text-primary/90 md:text-[36px]">
        Find your FPL team ID
      </h1>
      <p className="text-[15px] leading-relaxed text-text-primary/55">
        It takes about thirty seconds. Your team ID is the number in the
        address of your FPL Points page, straight after{" "}
        <code className="font-mono text-text-primary/75">/entry/</code>.
        It is public, it is not a password, and it is the only thing FlickStat
        needs to read your squad.
      </p>

      <AddressBar />

      {/* ── Desktop ──────────────────────────────────────── */}
      <Section eyebrow="On a computer" title="Read it off the address bar">
        <Steps
          items={[
            <>
              Go to{" "}
              <ExternalLink href="https://fantasy.premierleague.com">
                fantasy.premierleague.com
              </ExternalLink>{" "}
              and sign in.
            </>,
            <>
              Open the <strong className="text-text-primary/80">Points</strong>{" "}
              tab. Not Pick Team: that page&rsquo;s address ends in{" "}
              <code className="font-mono text-text-primary/75">/my-team</code>{" "}
              and has no number in it.
            </>,
            <>
              Look at the address bar. The number after{" "}
              <code className="font-mono text-text-primary/75">/entry/</code>{" "}
              is your team ID. The one after{" "}
              <code className="font-mono text-text-primary/75">/event/</code>{" "}
              is just the gameweek.
            </>,
          ]}
        />
      </Section>

      {/* ── App ──────────────────────────────────────────── */}
      <Section eyebrow="On your phone" title="Share your team link to yourself">
        <Steps
          items={[
            <>Open the FPL app and go to your team&rsquo;s Points page.</>,
            <>
              Tap the share option and copy the link. The app hides the
              address, so this is the quickest way to see it.
            </>,
            <>
              Paste it into your notes to read the number, or paste the whole
              link straight into FlickStat. We pull the ID out of it for you.
            </>,
          ]}
        />
        <p className="mt-4 text-[13px] leading-relaxed text-text-primary/45">
          No app? Open fantasy.premierleague.com in your phone&rsquo;s browser
          and follow the computer steps above.
        </p>
      </Section>

      {/* ── Safety ───────────────────────────────────────── */}
      <Section eyebrow="Is it safe?" title="Yes. It's an address, not a key">
        <p className="text-[14px] leading-relaxed text-text-primary/55">
          Everything your team ID points to is already public. Every rival in
          your mini-leagues can see it today by clicking your team name.
          Handing over the number gives away nothing they could not already
          see.
        </p>

        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <SafetyCard
            tone="shows"
            title="What it shows"
            items={[
              "Your team name and the name you registered",
              "Your picks, once each deadline has passed",
              "Points, overall rank and gameweek history",
              "Your mini-league positions",
            ]}
          />
          <SafetyCard
            tone="cannot"
            title="What it can't do"
            items={[
              "Sign in to your FPL account",
              "Make transfers or change your captain",
              "Reveal your email or password",
              "See this week's picks before the deadline",
            ]}
          />
        </div>

        <div className="mt-4 flex gap-3 rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.02] p-4">
          <ShieldCheck
            aria-hidden
            className="mt-0.5 h-4 w-4 shrink-0 text-orange-500"
          />
          <p className="text-[13px] leading-relaxed text-text-primary/55">
            <span className="font-semibold text-text-primary/80">
              What FlickStat does with it.
            </span>{" "}
            We save the number to your FlickStat profile and use it to read
            your squad from FPL&rsquo;s public data. We never ask for your FPL
            login. You can change or disconnect it any time from the{" "}
            <Link
              href="/fantasy/connect"
              className="text-text-primary/80 underline underline-offset-2 hover:text-orange-500"
            >
              connect page
            </Link>
            , and our{" "}
            <Link
              href="/privacy"
              className="text-text-primary/80 underline underline-offset-2 hover:text-orange-500"
            >
              privacy policy
            </Link>{" "}
            covers the rest.
          </p>
        </div>
      </Section>

      {/* ── Mistakes ─────────────────────────────────────── */}
      <Section eyebrow="Watch out" title="Three numbers that aren't your team ID">
        <ul className="space-y-3">
          <Mistake title="A mini-league ID">
            Addresses with{" "}
            <code className="font-mono text-text-primary/75">/leagues/</code>{" "}
            in them belong to a league, not a team. Out of context the two
            numbers look identical, so this is the easiest one to get wrong.
          </Mistake>
          <Mistake title="The gameweek number">
            In <code className="font-mono text-text-primary/75">/entry/1234567/event/12</code>,
            the 12 is the gameweek. Your ID is the long number before it.
          </Mistake>
          <Mistake title="A number from someone else's screenshot">
            If you didn&rsquo;t copy it from your own Points page, check where
            it came from. It may be a league, or someone else&rsquo;s team.
          </Mistake>
        </ul>
        <p className="mt-4 text-[13px] leading-relaxed text-text-primary/45">
          Pasting the whole link is fine, by the way. As long as it contains{" "}
          <code className="font-mono text-text-primary/70">/entry/</code>, we
          find the number in it.
        </p>
      </Section>

      {/* ── FAQ ──────────────────────────────────────────── */}
      <Section eyebrow="FAQ" title="Questions people ask">
        <div className="divide-y divide-text-primary/[0.06] rounded-xl border border-text-primary/[0.06]">
          {FAQ.map(({ q, a }) => (
            <details key={q} className="group px-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-[14px] font-semibold text-text-primary/80 hover:text-text-primary">
                {q}
                <ChevronDown
                  aria-hidden
                  className="h-4 w-4 shrink-0 text-text-primary/35 transition-transform group-open:rotate-180"
                />
              </summary>
              <p className="pb-4 text-[14px] leading-relaxed text-text-primary/55">
                {a}
              </p>
            </details>
          ))}
        </div>
      </Section>

      {/* ── CTA ──────────────────────────────────────────── */}
      <div className="mt-14 rounded-2xl border border-text-primary/[0.06] bg-text-primary/[0.02] px-6 py-8 text-center">
        <h2 className="text-[20px] font-black tracking-tight text-text-primary/90">
          Got your number?
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-text-primary/50">
          Connect your team and see your squad through xG, shot maps and
          Flickstat Grades.
        </p>
        <Link
          href="/fantasy/connect"
          className="mt-5 inline-block rounded-lg bg-text-primary px-6 py-3 text-[14px] font-semibold text-bg-primary transition hover:bg-text-primary/90"
        >
          Connect your team
        </Link>
      </div>

      <p className="mt-10 text-center text-[12px] leading-relaxed text-text-primary/35">
        FlickStat is an independent fan project. It is not affiliated with or
        endorsed by the Premier League or Fantasy Premier League.
      </p>
    </main>
  );
}

/* ── Pieces ─────────────────────────────────────────────── */

/**
 * A browser address bar with the team ID picked out — the one picture the
 * whole page is explaining. Scrolls sideways inside itself on a narrow phone
 * rather than wrapping the URL, because a wrapped URL no longer looks like
 * the thing the reader is meant to recognise.
 */
function AddressBar() {
  return (
    <figure className="mt-8">
      <div className="overflow-hidden rounded-xl border border-text-primary/[0.08] bg-text-primary/[0.02]">
        <div className="flex items-center gap-1.5 border-b border-text-primary/[0.06] px-3.5 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-text-primary/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-text-primary/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-text-primary/15" />
        </div>
        <div className="overflow-x-auto px-3.5 pb-4 pt-3.5">
          <div className="inline-flex whitespace-nowrap rounded-lg bg-text-primary/[0.04] px-3 py-2 font-mono text-[13px] text-text-primary/45 md:text-[14px]">
            fantasy.premierleague.com/entry/
            <span className="relative rounded bg-orange-500/15 px-1 font-bold text-orange-500">
              1234567
            </span>
            /event/12
          </div>
          <p className="mt-2.5 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-orange-500/80">
            ↑ Your team ID
          </p>
        </div>
      </div>
      <figcaption className="mt-2 text-[12px] text-text-primary/35">
        Example only. Your number and gameweek will differ.
      </figcaption>
    </figure>
  );
}

function Section({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-14">
      <p className="mb-2 font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/35">
        {eyebrow}
      </p>
      <h2 className="mb-5 text-[20px] font-black tracking-tight text-text-primary/90 md:text-[22px]">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className="space-y-4">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-500/10 font-mono text-[12px] font-bold text-orange-500">
            {i + 1}
          </span>
          <p className="pt-0.5 text-[14px] leading-relaxed text-text-primary/60">
            {item}
          </p>
        </li>
      ))}
    </ol>
  );
}

function SafetyCard({
  tone,
  title,
  items,
}: {
  tone: "shows" | "cannot";
  title: string;
  items: string[];
}) {
  const Icon = tone === "shows" ? Check : X;
  return (
    <div className="rounded-xl border border-text-primary/[0.06] bg-text-primary/[0.02] p-4">
      <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/40">
        {title}
      </p>
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-2.5 text-[13px] leading-relaxed text-text-primary/60">
            <Icon
              aria-hidden
              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                tone === "shows" ? "text-text-primary/40" : "text-orange-500"
              }`}
            />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Mistake({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="rounded-xl border border-text-primary/[0.06] p-4">
      <p className="mb-1 text-[14px] font-semibold text-text-primary/80">
        {title}
      </p>
      <p className="text-[13px] leading-relaxed text-text-primary/55">
        {children}
      </p>
    </li>
  );
}

function ExternalLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-text-primary/80 underline underline-offset-2 hover:text-orange-500"
    >
      {children}
    </a>
  );
}
