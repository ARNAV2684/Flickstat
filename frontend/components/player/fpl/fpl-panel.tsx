import { Shareable } from "@/components/ui/shareable";
import {
  getFplPlayerProfile,
  type FplProfileCurrent,
  type FplProfilePast,
} from "@/lib/queries/fpl-profile";
import { FplPlayerCard } from "./fpl-player-card";

/**
 * The Fantasy Premier League panel, beneath the Flickstat Grade.
 *
 * The rest of this page answers "how good is this footballer". This panel
 * answers "should I own him" — which is a different question, and the reason
 * it is a separate block rather than more rows on the key-numbers strip.
 *
 *
 * A DECISION CARD FIRST, A DATA SHEET SECOND.
 *
 * The panel used to print every number the game publishes at one weight, top
 * to bottom, two thousand pixels deep on a phone. Two things were wrong with
 * that. A manager deciding on a transfer looks at five things — price, form,
 * minutes, fixtures, points — and had to find them among forty. And the card
 * was too tall to share: the export is the whole wrapped subtree, so the image
 * was a scroll, not a post.
 *
 * So it is now two pieces:
 *
 *   THE CARD (inside `Shareable`) — a phone screen tall. The five decision
 *   numbers at the largest size, the signals they add up to, the fixture run,
 *   the three figures that matter FOR THIS POSITION (plus the DefCon tracker
 *   for a defender or midfielder), and the last five gameweeks with the
 *   season's consistency underneath. That is the image a share produces.
 *
 *   THE BREAKDOWN (outside it, collapsed) — every metric the registry holds,
 *   for the reader who wants the rest. It is a native `<details>`, so it costs
 *   no client JavaScript and opens without hydration.
 *
 *
 * IT WEARS THE LEAGUE'S COLOURS, AND THAT IS NOT DECORATION.
 *
 * Every other block on this page is painted in the CLUB's colour. This panel
 * is about a different game with different rules, and `.league-premier-league`
 * says so before a word is read. It must NOT also use the club colour: two
 * accent systems in one card is how the distinction gets lost.
 *
 * CONTRAST, MEASURED AGAINST THE CARD: mint `--league-secondary` is 14.8:1 and
 * safe anywhere. The violet primary (#963cff in dark) is used as a FILL behind
 * bold white numerals (4.8:1) and never as small text on the card. Mint is
 * reserved for things that PAID — a haul, a DefCon payout — so it keeps its
 * meaning rather than becoming the panel's body colour.
 *
 *
 * THE GATE IS THE QUERY'S. `getFplPlayerProfile` returns null unless this
 * player is in FPL, so a La Liga page renders nothing at all — no heading, no
 * empty card, no gap.
 *
 * IT MUST NOT HOLD UP THE PAGE. It is awaited inside its own `<Suspense>`
 * rather than joining the page's big `Promise.all`.
 */

/** a available · d doubtful · i injured · s suspended · u unavailable. */
function statusTone(status: string): { label: string; className: string } | null {
  switch (status) {
    case "a":
      return null; // Fit. Saying so would be noise on most pages.
    case "d":
      return { label: "Doubtful", className: "bg-result-draw/20 text-result-draw" };
    case "i":
      return { label: "Injured", className: "bg-result-loss/20 text-result-loss" };
    case "s":
      return { label: "Suspended", className: "bg-result-loss/20 text-result-loss" };
    default:
      return {
        label: "Unavailable",
        className: "bg-text-primary/10 text-text-primary/70",
      };
  }
}

// ─── The card ───────────────────────────────────────────────────────────────






/** A completed season: totals only, and it says so. */
function PastSeasonBody({ profile }: { profile: FplProfilePast }) {
  const s = profile.season;
  const figures: { label: string; value: string }[] = [
    { label: "Points", value: String(s.totalPoints) },
    { label: "Minutes", value: s.minutes.toLocaleString() },
    { label: "Starts", value: String(s.starts) },
    { label: "Goals", value: String(s.goals) },
    { label: "Assists", value: String(s.assists) },
    { label: "Clean sheets", value: String(s.cleanSheets) },
    { label: "Conceded", value: String(s.goalsConceded) },
    { label: "Bonus", value: String(s.bonus) },
    { label: "BPS", value: String(s.bps) },
    {
      label: "ICT",
      value: s.ictIndex == null ? "—" : s.ictIndex.toFixed(1),
    },
    {
      label: "Start price",
      value: s.startCost == null ? "—" : `£${s.startCost.toFixed(1)}m`,
    },
    {
      label: "End price",
      value: s.endCost == null ? "—" : `£${s.endCost.toFixed(1)}m`,
    },
  ];

  return (
    <>
      <dl className="m-0 grid grid-cols-2 gap-x-6 @lg:grid-cols-3 @3xl:grid-cols-4">
        {figures.map((f) => (
          <div
            key={f.label}
            className="flex items-baseline justify-between gap-3 border-b border-text-primary/5 py-2"
          >
            <dt className="text-eyebrow text-text-primary/55">
              {f.label}
            </dt>
            <dd className="m-0 text-stat-small text-text-primary/85">
              {f.value}
            </dd>
          </div>
        ))}
      </dl>
      {/* THE ABSENCE, STATED ONCE. FPL publishes no xG, xA, xGC or defensive
          contribution in its past-season history. Twelve dashes would imply we
          lost them. */}
      <p className="mb-0 mt-4 text-body-small text-text-primary/55">
        FPL publishes season totals only for completed seasons — no expected
        goals, and no defensive contribution, which the game did not score at
        the time.
      </p>
    </>
  );
}

function StatusLine({ profile }: { profile: FplProfileCurrent | FplProfilePast }) {
  const flag = profile.mode === "current" ? statusTone(profile.row.status) : null;
  const chance = profile.mode === "current" ? profile.row.chance_next : null;
  const news = profile.mode === "current" ? profile.row.news : null;

  return (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* FPL's registered position, which may disagree with the
            PositionCard below the radar — a converted wing-back is a DEF in
            the game however far forward he plays. */}
        <span
          className="rounded-[var(--radius-badge)] bg-league-primary px-2 py-1 text-eyebrow text-league-contrast"
          title="The position FPL has him registered in — which is what the game pays him by"
        >
          {profile.position}
        </span>
        <span className="text-eyebrow text-text-primary/55">
          {profile.seasonLabel}
          {profile.mode === "past" && " · Completed season"}
        </span>
        {/* Availability, only when there is something to say. Whether he plays
            is prior to every number below it, so it sits on the first line. */}
        {flag && (
          <span
            className={`ml-auto rounded-[var(--radius-pill)] px-2.5 py-1 text-eyebrow ${flag.className}`}
          >
            {flag.label}
            {chance != null && ` · ${chance}%`}
          </span>
        )}
      </div>
      {flag && news && (
        <p className="m-0 line-clamp-2 text-body-medium text-text-primary/70">
          {news}
        </p>
      )}
    </div>
  );
}

// ─── The breakdown ──────────────────────────────────────────────────────────



// ─── The panel ──────────────────────────────────────────────────────────────

export async function FplPanel({
  lensPlayerId,
  seasonStartYear,
  playerName,
  teamName,
  slug,
}: {
  lensPlayerId: string;
  /** The page's resolved scope. The panel never picks its own season. */
  seasonStartYear: number;
  playerName: string;
  /** Null for a club we have not bridged. The export context drops the segment
   *  rather than printing "null" into a shared image. */
  teamName: string | null;
  slug: string;
}) {
  const profile = await getFplPlayerProfile(lensPlayerId, seasonStartYear);
  if (!profile) return null;

  const exportContext = (
    <>
      <span>{playerName}</span>
      {teamName && (
        <>
          <span>·</span>
          <span>{teamName}</span>
        </>
      )}
      <span>·</span>
      <span>{profile.position}</span>
    </>
  );

  // THE CURRENT SEASON IS THE FANTASY FLOW'S DOSSIER (fpl-player-card.tsx), so
  // this card and the team page's "About the player" panel are one design, and
  // the viz API serves the same component. Its spine and position block are
  // the full metric registry, which is why the old "Full FPL breakdown" below
  // the card is gone: it listed the same metrics a second time.
  if (profile.mode === "current") {
    return (
      <section>
        <Shareable
          filename={`flickstat-fpl-${slug}`}
          shareTitle={`${playerName}, Fantasy Premier League`}
          bgColor="#0b0b0b"
          exportContext={exportContext}
        >
          <h1 className="mb-3 text-eyebrow text-text-muted">Fantasy Premier League</h1>
          <FplPlayerCard profile={profile} />
        </Shareable>
      </section>
    );
  }

  // A past season: FPL publishes one summary row, which the league card shows.
  return (
    <section className="league-premier-league">
      <Shareable
        filename={`flickstat-fpl-${slug}`}
        shareTitle={`${playerName}, Fantasy Premier League`}
        bgColor="#0b0b0b"
        exportContext={exportContext}
      >
        <h1 className="mb-3 text-eyebrow text-text-muted">
          Fantasy Premier League
        </h1>

        <div className="@container overflow-hidden rounded-[var(--radius-card)] border border-(--league-hairline) bg-greys-950">
          {/* The brand rule. A 2px gradient carries no text, so the sub-4.5:1
              members of the palette are used exactly where they are safe. */}
          <div className="h-0.5 w-full" style={{ background: "var(--league-gradient)" }} />

          <div className="bg-(--league-wash) px-4 pt-4 @sm:px-5 @sm:pt-5">
            <StatusLine profile={profile} />
            <PastSeasonBody profile={profile} />

            {/* The foot: the share button's height on screen and the export
                watermark's in the image, so neither sits on data. */}
            <div className="flex h-12 flex-col items-center justify-center gap-1 text-eyebrow text-text-primary/45">
              <span>FPL data · {profile.seasonLabel}</span>
            </div>
          </div>
        </div>
      </Shareable>
    </section>
  );
}
