import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Shareable } from "@/components/ui/shareable";
import { dossierLayout } from "@/components/fantasy/dossier/metrics";
import {
  getFplPlayerProfile,
  type FplProfileCurrent,
  type FplProfilePast,
} from "@/lib/queries/fpl-profile";
import { MIN_MINUTES_FOR_PER_90 } from "@/lib/utils/fpl-stats";
import { FplDefconTracker } from "./fpl-defcon";
import { FplFixtureRun } from "./fpl-fixture-run";
import { FplGwForm } from "./fpl-gw-form";
import {
  formHistory,
  minutesRead,
  positionLens,
  signals,
  type Signal,
  type Tip,
} from "./fpl-insights";
import { FplMetricBlock } from "./fpl-metric-block";
import { SectionLabel, TIP_CUE } from "./fpl-section-label";
import { StatTip } from "./fpl-stat-tip";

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

/** One of the four headline figures. The unit is set smaller than the number. */
function HeadlineStat({
  label,
  value,
  unitBefore,
  unitAfter,
  sub,
  tip,
}: {
  label: string;
  value: string;
  unitBefore?: string;
  unitAfter?: string;
  sub: string;
  tip: Tip;
}) {
  return (
    // The negative margin gives the hover wash room around the figures
    // without moving them; the grid gap is wide enough that neighbours touch
    // at most.
    <StatTip tip={tip} className="-m-1.5 min-w-0 rounded-[var(--radius-badge)] p-1.5">
      <dt className={`font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55 ${TIP_CUE}`}>
        {label}
      </dt>
      <dd className="m-0 mt-1">
        <span className="block whitespace-nowrap font-mono text-[22px] font-bold leading-none tabular-nums text-text-primary @sm:text-[26px]">
          {unitBefore && <span className="text-[0.7em] font-semibold text-text-primary/70">{unitBefore}</span>}
          {value}
          {unitAfter && <span className="text-[0.7em] font-semibold text-text-primary/70">{unitAfter}</span>}
        </span>
        <span className="mt-1 block truncate text-[12px] leading-tight text-text-primary/55">
          {sub}
        </span>
      </dd>
    </StatTip>
  );
}

/**
 * Price, form, minutes, points: the four numbers that decide most transfers
 * outright, at the largest size on the card. Fixtures are the fifth, and get
 * their own row because they are five values, not one.
 */
function Headline({ profile }: { profile: FplProfileCurrent }) {
  const { row } = profile;
  const mins = minutesRead(profile);

  return (
    <dl className="m-0 grid grid-cols-4 gap-x-3 @sm:gap-x-5">
      <HeadlineStat
        label="Price"
        unitBefore="£"
        value={row.price.toFixed(1)}
        unitAfter="m"
        sub={row.ownership == null ? "—" : `${row.ownership.toFixed(1)}% own`}
        tip={{
          term: "Price",
          body: "What he costs in FPL. It rises or falls £0.1m at a time as managers buy and sell him.",
          note:
            row.ownership == null
              ? undefined
              : `Owned by ${row.ownership.toFixed(1)}% of FPL managers.`,
        }}
      />
      <HeadlineStat
        label="Form"
        value={row.form == null ? "—" : row.form.toFixed(1)}
        sub="30-day avg"
        tip={{
          term: "Form",
          body: "FPL's own figure: his average points per match across his club's games in the last 30 days. The quickest read of who is hot right now.",
          note:
            row.form == null || row.points_per_game == null
              ? undefined
              : `${row.form.toFixed(1)} now, against ${row.points_per_game.toFixed(1)} a game across the season.`,
        }}
      />
      <HeadlineStat
        label="Mins"
        value={mins.perStart == null ? "—" : String(Math.round(mins.perStart))}
        unitAfter={mins.perStart == null ? undefined : "′"}
        sub={
          mins.played == null || mins.historyStarts == null
            ? `${mins.starts} starts`
            : `${mins.historyStarts}/${mins.played} starts`
        }
        tip={{
          term: "Minutes per start",
          body: "His season minutes divided by his starts — roughly how long he stays on when he starts. 60 is the line: below it he loses an appearance point and any clean sheet.",
          note:
            mins.played == null || mins.historyStarts == null
              ? `${mins.starts} starts this season.`
              : `Started ${mins.historyStarts} of the ${mins.played} games he played.`,
        }}
      />
      <HeadlineStat
        label="Pts/G"
        value={row.points_per_game == null ? "—" : row.points_per_game.toFixed(1)}
        sub={`${row.total_points} total`}
        tip={{
          term: "Points per game",
          body: "His total points divided by the games he has played. Fairer than the season total, which rewards simply being available.",
          note: `${row.total_points} points in total this season.`,
        }}
      />
    </dl>
  );
}

function SignalChips({ items }: { items: Signal[] }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="Signals" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {items.map((s) => (
        <StatTip
          as="li"
          key={s.key}
          tip={s.tip}
          slop
          className={`flex items-center gap-1 rounded-[var(--radius-pill)] px-2 py-1 text-[12px] font-semibold leading-none ${
            s.tone === "up"
              ? "bg-league-secondary/[0.12] text-league-secondary"
              : "bg-result-loss/15 text-orange-300"
          }`}
        >
          <span aria-hidden="true" className="text-[10px]">
            {s.tone === "up" ? "▲" : "▼"}
          </span>
          {s.label}
        </StatTip>
      ))}
    </ul>
  );
}

function PositionLensBlock({ profile }: { profile: FplProfileCurrent }) {
  const lens = positionLens(profile);
  if (!lens) return null;
  return (
    <section aria-label={lens.heading} className="min-w-0">
      <SectionLabel>{lens.heading}</SectionLabel>
      <dl className="m-0 mt-2 grid grid-cols-3 gap-1.5">
        {lens.stats.map((s) => (
          <StatTip
            key={s.key}
            tip={s.tip}
            className="min-w-0 rounded-[var(--radius-badge)] bg-text-primary/[0.035] px-2.5 py-2.5 @sm:px-3"
          >
            <dt className={`truncate font-mono text-[11px] font-bold uppercase tracking-normal text-text-primary/55 ${TIP_CUE}`}>
              {s.label}
            </dt>
            <dd className="m-0">
              <span className="mt-1 block font-mono text-[20px] font-bold leading-none tabular-nums text-text-primary">
                {s.value}
              </span>
              <span className="mt-1 block truncate text-[12px] leading-tight text-text-primary/55">
                {s.sub}
              </span>
            </dd>
          </StatTip>
        ))}
      </dl>
    </section>
  );
}

function CurrentCard({ profile }: { profile: FplProfileCurrent }) {
  const { row, position, defcon } = profile;
  const history = formHistory(profile);

  return (
    // Two columns once the CARD (not the viewport) is wide enough, so the
    // share image is landscape on a desktop and a phone screen tall on a
    // phone, from the same markup. Left: the decision and the position read.
    // Right: the evidence over time. On a phone the two simply stack.
    //
    // FLEX GAPS, NOT `space-y`: several children carry `m-0` to reset UA
    // margins on dl/ul/p, and `space-y` is a margin, so it would lose.
    <div className="grid gap-4 @3xl:grid-cols-2 @3xl:gap-x-8">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-3">
          <Headline profile={profile} />
          <SignalChips items={signals(profile)} />
        </div>
        <FplFixtureRun fixtures={row.fixtures} />
        <PositionLensBlock profile={profile} />
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        {/* A keeper gets no DefCon row and a forward no tracker — see
            FplDefconTracker for why. */}
        {defcon && (position === "DEF" || position === "MID") && (
          <FplDefconTracker
            defcon={defcon}
            position={position}
            minutes={row.minutes}
            defensiveContribution={row.defensive_contribution}
            history={history}
          />
        )}
        <FplGwForm history={history} roundsHit={defcon?.roundsHit ?? []} />
      </div>
    </div>
  );
}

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
            <dt className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/55">
              {f.label}
            </dt>
            <dd className="m-0 font-mono text-[14px] font-semibold tabular-nums text-text-primary/85">
              {f.value}
            </dd>
          </div>
        ))}
      </dl>
      {/* THE ABSENCE, STATED ONCE. FPL publishes no xG, xA, xGC or defensive
          contribution in its past-season history. Twelve dashes would imply we
          lost them. */}
      <p className="mb-0 mt-4 text-[12px] leading-relaxed text-text-primary/55">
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
          className="rounded-[var(--radius-badge)] bg-league-primary px-2 py-1 font-mono text-[12px] font-bold tracking-[1px] text-league-contrast"
          title="The position FPL has him registered in — which is what the game pays him by"
        >
          {profile.position}
        </span>
        <span className="font-mono text-[12px] uppercase tracking-[1px] text-text-primary/55">
          {profile.seasonLabel}
          {profile.mode === "past" && " · Completed season"}
        </span>
        {/* Availability, only when there is something to say. Whether he plays
            is prior to every number below it, so it sits on the first line. */}
        {flag && (
          <span
            className={`ml-auto rounded-[var(--radius-pill)] px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-[1px] ${flag.className}`}
          >
            {flag.label}
            {chance != null && ` · ${chance}%`}
          </span>
        )}
      </div>
      {flag && news && (
        <p className="m-0 line-clamp-2 text-[13px] leading-snug text-text-primary/70">
          {news}
        </p>
      )}
    </div>
  );
}

// ─── The breakdown ──────────────────────────────────────────────────────────

/**
 * Everything else, folded away. The registry's position block and spine, as
 * before — the card above is a reading of these numbers, not a replacement
 * for them, and a reader who wants BPS or transfers-in should still get them.
 */
function Breakdown({ profile }: { profile: FplProfileCurrent }) {
  const { row, position } = profile;
  const { spine, block } = dossierLayout(position);
  const source = { row };

  return (
    <div className="space-y-6">
      {block && <FplMetricBlock section={block} source={source} columns={3} />}
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
        {spine
          // The fixture run is the card's; drawing the registry's too would
          // print the same five fixtures twice.
          .filter((section) => section.key !== "fixtures")
          .map((section) => (
            <FplMetricBlock key={section.key} section={section} source={source} />
          ))}
      </div>
      {row.minutes < MIN_MINUTES_FOR_PER_90 && (
        <p className="m-0 text-[12px] leading-relaxed text-text-primary/55">
          Per-90 rates appear once he has played {MIN_MINUTES_FOR_PER_90}{" "}
          minutes — three full matches — so a small sample cannot print the
          loudest number on the page.
        </p>
      )}
    </div>
  );
}

function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="group mt-3 overflow-hidden rounded-[var(--radius-card)] border border-(--league-hairline) bg-(--league-wash)">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-[13px] font-semibold text-text-primary/80 transition-colors hover:text-text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-league-secondary sm:px-5 [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronDown
          size={16}
          strokeWidth={2}
          aria-hidden="true"
          className="shrink-0 text-text-primary/55 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="border-t border-(--league-hairline) p-4 sm:p-5">{children}</div>
    </details>
  );
}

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

  return (
    <section className="league-premier-league">
      <Shareable
        filename={`flickstat-fpl-${slug}`}
        shareTitle={`${playerName} — Fantasy Premier League`}
        // greys-950, as hex: html-to-image paints this onto a canvas, which
        // cannot read a CSS custom property. Matches the card's `bg-greys-950`.
        bgColor="#0b0b0b"
        exportContext={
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
        }
      >
        <h1 className="mb-3 text-[12px] font-semibold uppercase tracking-widest text-text-muted">
          Fantasy Premier League
        </h1>

        <div className="@container overflow-hidden rounded-[var(--radius-card)] border border-(--league-hairline) bg-greys-950">
          {/* The brand rule. A 2px gradient carries no text, so the sub-4.5:1
              members of the palette are used exactly where they are safe. */}
          <div className="h-0.5 w-full" style={{ background: "var(--league-gradient)" }} />

          <div className="bg-(--league-wash) px-4 pt-4 @sm:px-5 @sm:pt-5">
            <StatusLine profile={profile} />
            {profile.mode === "current" ? (
              <CurrentCard profile={profile} />
            ) : (
              <PastSeasonBody profile={profile} />
            )}

            {/* The foot. Its height is the share button's (bottom-right, on
                screen) and the export watermark's (bottom-left, in the image)
                — neither may sit on data. The stamp says how fresh the image
                is, which a screenshot shared on a Tuesday needs. */}
            <div className="flex h-12 flex-col items-center justify-center gap-1 font-mono text-[11px] uppercase tracking-[1px] text-text-primary/45">
              {/* How to get at the explanations, said once and on screen only:
                  in a posted image there is nothing to tap. Worded for the
                  reader's own pointer. */}
              {profile.mode === "current" && (
                <span className="font-sans text-[12px] normal-case tracking-normal text-text-primary/55 [[data-shareable-capture]_&]:hidden">
                  <span className="pointer-coarse:hidden">Hover</span>
                  <span className="hidden pointer-coarse:inline">Tap</span> any stat to see what it means
                </span>
              )}
              <span>
                {profile.mode === "current"
                  ? `FPL data · after GW${profile.event}`
                  : `FPL data · ${profile.seasonLabel}`}
              </span>
            </div>
          </div>
        </div>
      </Shareable>

      {profile.mode === "current" && (
        <Disclosure summary="Full FPL breakdown">
          <Breakdown profile={profile} />
        </Disclosure>
      )}
    </section>
  );
}
