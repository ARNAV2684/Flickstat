import type { Metadata } from "next";
import Link from "next/link";
import {
  PolicyEmail,
  PolicyPage,
  PolicySection,
} from "@/components/legal/policy-page";

export const metadata: Metadata = {
  title: "Terms of Service | FlickStat",
  description: "The terms that apply when you use FlickStat.",
};

export default function TermsPage() {
  return (
    <PolicyPage title="Terms of Service">
      <PolicySection title="About these terms">
        <p>
          These terms apply when you use FlickStat (www.flickstat.com), a
          football statistics and data visualisation platform. By using the
          site or creating an account, you agree to them. If you don&apos;t
          agree, please don&apos;t use the site.
        </p>
        <p>
          Our{" "}
          <Link href="/privacy" className="text-orange-500 hover:underline">
            Privacy Policy
          </Link>{" "}
          explains what data we collect and how we use it.
        </p>
      </PolicySection>

      <PolicySection title="Your account">
        <p>
          You can use most of FlickStat without an account. If you create one,
          use an email address you control, keep access to it secure, and
          don&apos;t pretend to be someone else. You must be at least 13 years
          old.
        </p>
        <p>
          You&apos;re responsible for what you do on the site, including the
          display name you choose. We may remove names or content that are
          abusive, misleading or unlawful.
        </p>
      </PolicySection>

      <PolicySection title="Connecting a fantasy team">
        <p>
          If you connect a Fantasy Premier League team, connect only your own.
          You can disconnect it at any time.
        </p>
      </PolicySection>

      <PolicySection title="Stats, predictions and suggestions">
        <p>
          Our stats, ratings, predictions and fantasy suggestions are for
          information and entertainment. Data can be late, incomplete or wrong,
          and we don&apos;t promise any result from using it. Nothing on
          FlickStat is betting or financial advice.
        </p>
      </PolicySection>

      <PolicySection title="Fair use">
        <p>Please don&apos;t:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            scrape the site, or copy our data in bulk, without our written
            permission
          </li>
          <li>
            disrupt the site, get around its security, or access accounts or
            data that aren&apos;t yours
          </li>
          <li>use the site for anything unlawful</li>
        </ul>
        <p>Sharing links, screenshots and our share cards is welcome.</p>
      </PolicySection>

      <PolicySection title="Other companies">
        <p>
          FlickStat is independent. We aren&apos;t affiliated with or endorsed
          by the Premier League, Fantasy Premier League, or any league, club or
          player. Names, badges and photos belong to their owners.
        </p>
        <p>
          We show advertising and link to other sites. We aren&apos;t
          responsible for what those sites contain or do.
        </p>
      </PolicySection>

      <PolicySection title="Our responsibility to you">
        <p>
          We provide FlickStat as it is, and can&apos;t promise that it will
          always be available or free of errors. As far as the law allows, we
          aren&apos;t liable for losses that come from using it or relying on
          its data. Nothing in these terms limits rights that the law
          doesn&apos;t allow us to limit.
        </p>
      </PolicySection>

      <PolicySection title="Ending your use">
        <p>
          You can stop using FlickStat at any time, and email us to delete your
          account. We may suspend or close accounts that break these terms.
        </p>
      </PolicySection>

      <PolicySection title="Changes to these terms">
        <p>
          If we make an important change, we&apos;ll update this page and the
          date at the top, and ask signed-in users to accept the new version.
        </p>
      </PolicySection>

      <PolicySection title="Contact">
        <p>
          Questions about these terms? Email us at <PolicyEmail />.
        </p>
      </PolicySection>
    </PolicyPage>
  );
}
