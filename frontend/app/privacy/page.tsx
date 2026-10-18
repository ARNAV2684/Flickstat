import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy | FlickStat",
  description:
    "How FlickStat handles your data: accounts, cookies, advertising and analytics.",
};

/* ── Section ────────────────────────────────────────── */
function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-8">
      <h2 className="text-text-primary text-sm font-bold tracking-tight mb-2">
        {title}
      </h2>
      <div className="text-text-muted text-xs leading-relaxed space-y-2">
        {children}
      </div>
    </section>
  );
}

/* ── Page ───────────────────────────────────────────── */
export default function PrivacyPage() {
  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 md:px-8 py-8">
      <h1 className="text-lg font-bold text-text-primary mb-1">
        Privacy Policy
      </h1>
      <p className="font-mono text-[10px] uppercase tracking-[2px] text-text-primary/20 mb-8">
        Last updated: July 5, 2026
      </p>

      <Section title="Who we are">
        <p>
          FlickStat (www.flickstat.com) is a football statistics and data
          visualisation platform. This page explains what data we collect,
          why, and the choices you have. Questions? Email us at{" "}
          <a
            href="mailto:flickstat@gmail.com"
            className="text-orange-500 hover:underline"
          >
            flickstat@gmail.com
          </a>
          .
        </p>
      </Section>

      <Section title="What we collect">
        <p>
          <span className="text-text-secondary">Browsing without an account:</span>{" "}
          you can use almost all of FlickStat without signing in. We collect
          anonymous, aggregated usage analytics (page views, device type,
          country) to understand which features people use. This analytics
          data is not tied to your identity.
        </p>
        <p>
          <span className="text-text-secondary">If you create an account:</span>{" "}
          we store your email address and the display name you choose, plus
          content you create on the site (for example, match predictions and
          leaderboard entries). We use this only to operate those features. We
          never sell your personal data.
        </p>
      </Section>

      <Section title="Advertising and cookies">
        <p>
          We use Google AdSense to show advertising on some pages. Google and
          its partners use cookies to serve ads, including the DoubleClick
          cookie, which may serve ads based on your visits to this and other
          websites (&ldquo;personalised advertising&rdquo;).
        </p>
        <p>
          You can opt out of personalised advertising by visiting{" "}
          <a
            href="https://adssettings.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-orange-500 hover:underline"
          >
            Google Ads Settings
          </a>
          , or opt out of many third-party advertising cookies at{" "}
          <a
            href="https://www.aboutads.info/choices"
            target="_blank"
            rel="noopener noreferrer"
            className="text-orange-500 hover:underline"
          >
            aboutads.info
          </a>
          . Visitors in the EU/UK are shown a consent message before any
          advertising cookies are set, and can change their choice at any
          time.
        </p>
        <p>
          More detail on how Google uses data from sites that use its
          services:{" "}
          <a
            href="https://policies.google.com/technologies/partner-sites"
            target="_blank"
            rel="noopener noreferrer"
            className="text-orange-500 hover:underline"
          >
            policies.google.com/technologies/partner-sites
          </a>
          .
        </p>
      </Section>

      <Section title="Analytics">
        <p>
          We use privacy-friendly, aggregated analytics (Vercel Analytics) to
          measure traffic and performance. It does not use cross-site tracking
          cookies and does not build profiles of individual visitors.
        </p>
      </Section>

      <Section title="Where your data lives">
        <p>
          Account data is stored with Supabase, our database provider. The
          site is hosted on Vercel. Both are industry-standard providers with
          their own security and compliance programmes.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          You can request a copy of the personal data we hold about you, ask
          us to correct it, or ask us to delete your account and its data
          entirely. Email{" "}
          <a
            href="mailto:flickstat@gmail.com"
            className="text-orange-500 hover:underline"
          >
            flickstat@gmail.com
          </a>{" "}
          from the address on your account and we&apos;ll action it within 30
          days.
        </p>
      </Section>

      <Section title="Children">
        <p>
          FlickStat is not directed at children under 13, and we do not
          knowingly collect personal data from them.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>
          If we materially change how we handle your data, we&apos;ll update
          this page and the date at the top. Continued use of the site after a
          change means you accept the updated policy.
        </p>
      </Section>
    </div>
  );
}
