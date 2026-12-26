import type { Metadata } from "next";
import { PolicyPage, PolicySection } from "@/components/legal/policy-page";

export const metadata: Metadata = {
  title: "Privacy Policy | FlickStat",
  description:
    "How FlickStat handles your data: accounts, cookies, advertising and analytics.",
};

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy Policy">
      <PolicySection title="Who we are">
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
      </PolicySection>

      <PolicySection title="What we collect">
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
        <p>
          <span className="text-text-secondary">
            If you connect your Fantasy Premier League team:
          </span>{" "}
          we store your FPL team ID and save your team&apos;s history from FPL.
          This includes your team name each season, squads, captains, chips,
          transfers, points, ranks, past seasons and mini-league positions. We
          use it to provide and improve our fantasy features, including training
          the models behind our suggestions. We also save the manager name on
          your FPL account, and don&apos;t show it publicly. You can disconnect
          your team at any time: we&apos;ll delete the manager name and stop
          saving new data. To have the rest of your saved data deleted, email us.
        </p>
      </PolicySection>

      <PolicySection title="Advertising and cookies">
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
      </PolicySection>

      <PolicySection title="Analytics">
        <p>
          We use privacy-friendly, aggregated analytics (Vercel Analytics) to
          measure traffic and performance. It does not use cross-site tracking
          cookies and does not build profiles of individual visitors.
        </p>
      </PolicySection>

      <PolicySection title="Where your data lives">
        <p>
          Account data is stored with Supabase, our database provider. The
          site is hosted on Vercel. Both are industry-standard providers with
          their own security and compliance programmes.
        </p>
      </PolicySection>

      <PolicySection title="Your rights">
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
      </PolicySection>

      <PolicySection title="Children">
        <p>
          FlickStat is not directed at children under 13, and we do not
          knowingly collect personal data from them.
        </p>
      </PolicySection>

      <PolicySection title="Changes to this policy">
        <p>
          If we materially change how we handle your data, we&apos;ll update
          this page and the date at the top, and ask signed-in users to review
          the new version.
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
