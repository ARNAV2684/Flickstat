import { Shareable } from "@/components/ui/shareable";
import { FplFixturePill } from "@/components/fantasy/fpl-fixture-pill";
import { dossierLayout } from "@/components/fantasy/dossier/metrics";
import {
  getFplPlayerProfile,
  type FplProfileCurrent,
  type FplProfilePast,
} from "@/lib/queries/fpl-profile";
import {
  meanDifficulty,
  MIN_MINUTES_FOR_PER_90,
} from "@/lib/utils/fpl-stats";
import { FplDefconCard } from "./fpl-defcon";
import { FplFormBars } from "./fpl-form-bars";
import { FplMetricBlock } from "./fpl-metric-block";

/**
 * The Fantasy Premier League panel, beneath the Flickstat Grade.
 *
 * The rest of this page answers "how good is this footballer". This panel
 * answers "what is he worth in the game" — price, ownership, what FPL PAYS for
 * the position he is registered in, and what he is about to play. Those are
 * different questions, which is the reason it is a separate block rather than
 * more rows on the key-numbers strip.
 *
 *
 * IT WEARS THE LEAGUE'S COLOURS, AND THAT IS NOT DECORATION.
 *
 * Every other block on this page is painted in the CLUB's colour —
 * `player.colour_primary` drives the ambient page glow, the key-stat hairlines,
 * the radar polygon, the grade card. That is the page's grammar: this colour
 * means this player's team.
 *
 * This panel is the one block that is not about the club. It is about a
 * different game, with different rules and a different scoring system, and
 * `.league-premier-league` says so before a word is read. The palette, the dark
 * lifts (#38003c is invisible on our ground; Electric Violet is the palette's
 * own light member) and the derived wash/hairline/gradient all come from
 * `app/globals.css` — nothing here invents a colour.
 *
 * It therefore must NOT also use the club colour. Two accent systems in one
 * card is how the distinction gets lost.
 *
 * CONTRAST RULE, MEASURED AGAINST THE #0a0a0a CARD: mint `--league-secondary`
 * is 14.8:1 and safe anywhere, including 10px labels. The pink accent (4.3:1)
 * and the violet primary (4.1:1) are BELOW 4.5:1 and are for fills, hairlines
 * and large numerals only — never small text. Mint is further reserved for
 * numbers that actually paid, so it stays meaningful rather than becoming the
 * panel's body colour.
 *
 *
 * THE GATE IS THE QUERY'S. `getFplPlayerProfile` returns null unless this
 * player is in FPL, so a La Liga page renders nothing at all — no heading, no
 * empty card, no gap. That is why this returns `null` rather than a "no FPL
 * data" state: this page serves the top five leagues, so a missing panel is the
 * correct answer for most of the surface.
 *
 *
 * IT MUST NOT HOLD UP THE PAGE. Like the compare band, this is awaited inside
 * its own `<Suspense>` rather than joining the page's big `Promise.all`, so the
 * radar and the maps paint on schedule and a non-FPL player costs the page one
 * cached lookup.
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
        className: "bg-text-primary/10 text-text-primary/60",
      };
  }
}

/** The four figures that decide most of the question outright. */
function Headline({ profile }: { profile: FplProfileCurrent }) {
  const { row } = profile;
  const figures: { label: string; value: string; title: string }[] = [
    {
      label: "Price",
      value: `£${row.price.toFixed(1)}m`,
      title: "His current price in the game",
    },
    {
      label: "Form",
      value: row.form == null ? "—" : row.form.toFixed(1),
      title: "Average points over the last 30 days",
    },
    {
      label: "Owned by",
      value: row.ownership == null ? "—" : `${row.ownership.toFixed(1)}%`,
      title: "Selected by, as a percentage of all FPL managers",
    },
    {
      label: "Points",
      value: String(row.total_points),
      title: "Total FPL points this season",
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {figures.map((f) => (
        <div key={f.label} title={f.title}>
          <dt className="font-mono text-[10px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
            {f.label}
          </dt>
          {/* Large enough that the 4.1:1 violet would be legal here — and it
              still is not used. These four are the panel's baseline, not its
              highlight, and colouring them would leave nothing louder to say
              "this one paid". */}
          <dd className="m-0 font-mono text-[22px] font-bold leading-tight tabular-nums text-text-primary">
            {f.value}
          </dd>
        </div>
      ))}
    </dl>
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
      <dl className="grid grid-cols-2 gap-x-6 sm:grid-cols-3 lg:grid-cols-4">
        {figures.map((f) => (
          <div
            key={f.label}
            className="flex items-baseline justify-between gap-3 border-b border-text-primary/5 py-2"
          >
            <dt className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
              {f.label}
            </dt>
            <dd className="m-0 font-mono text-[14px] font-semibold tabular-nums text-text-primary/85">
              {f.value}
            </dd>
          </div>
        ))}
      </dl>
      {/* THE ABSENCE, STATED ONCE. FPL publishes no xG, xA, xGC or defensive
          contribution in its past-season history — the last of those did not
          exist for most of these seasons. Twelve dashes would imply we lost
          them. */}
      <p className="mt-4 text-[12px] leading-relaxed text-text-primary/45">
        FPL publishes season totals only for completed seasons — no expected
        goals, and no defensive contribution, which the game did not score at
        the time.
      </p>
    </>
  );
}

function CurrentBody({ profile }: { profile: FplProfileCurrent }) {
  const { row, position, defcon } = profile;
  const { spine, block } = dossierLayout(position);
  const source = { row };
  const flag = statusTone(row.status);
  const run = meanDifficulty(row.fixtures);

  return (
    <div className="space-y-6">
      {/* Availability first, and only when there is something to say. Whether
          he plays is prior to every number below it. */}
      {flag && (
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-[var(--radius-pill)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[1.5px] ${flag.className}`}
          >
            {flag.label}
          </span>
          {row.news && (
            <span className="text-[12px] leading-relaxed text-text-primary/60">
              {row.news}
            </span>
          )}
        </div>
      )}

      <Headline profile={profile} />

      {/* THE POSITION BLOCK COMES BEFORE THE SPINE, which is this panel's one
          departure from the dossier's order. The dossier is answering "should I
          transfer him out", where availability and price dominate. A reader
          here already knows who the player is and came for what makes THIS
          player different — so the specialist read leads. */}
      {block && (
        <div className="space-y-4">
          {/* A keeper gets no DefCon row from 0133 (the category does not apply)
              and a forward gets no card: no forward in the game has ever cleared
              the bar — 0 of 302 matches, best 8 against 12 — so "0 of 4" would
              render on every striker page and teach the reader to skim. His rate
              is in the block below, where it belongs. */}
          {defcon && position !== "FWD" && (
            <FplDefconCard
              defcon={defcon}
              position={position}
              minutes={row.minutes}
              defensiveContribution={row.defensive_contribution}
            />
          )}
          <FplMetricBlock section={block} source={source} columns={3} />
        </div>
      )}

      {/* Form, with the DefCon weeks marked. */}
      {profile.history.length > 0 && (
        <section aria-label="Recent form">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/70">
              Last {profile.history.length} gameweeks
            </h4>
            {defcon && defcon.hits > 0 && (
              <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[1px] text-text-primary/35">
                <span className="block size-1.5 rounded-full bg-league-secondary" />
                Def. bonus
              </span>
            )}
          </div>
          <div className="mt-3">
            <FplFormBars
              history={profile.history}
              roundsHit={defcon?.roundsHit ?? []}
              threshold={defcon?.threshold ?? null}
            />
          </div>
        </section>
      )}

      {/* Fixtures — FPL's own 1–5 difficulty wash, not our palette. Its readers
          already parse that scale, and re-skinning it would cost them the one
          convention they arrive with. */}
      {row.fixtures.length > 0 && (
        <section aria-label="Upcoming fixtures">
          <div className="flex items-baseline justify-between gap-2">
            <h4 className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/70">
              Next {row.fixtures.length}
            </h4>
            {run != null && (
              <span
                className="font-mono text-[10px] tabular-nums text-text-primary/35"
                title="Average FPL difficulty across the run. Lower is kinder."
              >
                Difficulty {run.toFixed(1)}
              </span>
            )}
          </div>
          <div className="mt-2">
            <FplFixturePill fixtures={row.fixtures} />
          </div>
        </section>
      )}

      {/* The spine: the questions asked of every player whatever he plays. */}
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 lg:grid-cols-2">
        {spine
          // The fixture run is already drawn above, in FPL's own idiom and at
          // the width it needs. Rendering the registry's version too would
          // print the same five pills twice on one card.
          .filter((section) => section.key !== "fixtures")
          .map((section) => (
            <FplMetricBlock
              key={section.key}
              section={section}
              source={source}
            />
          ))}
      </div>

      {/* Said once, at the foot, rather than as a dash on every rate. Only 195
          of 667 players clear the bar at this stage of a season, so this is the
          common case and not an edge one. */}
      {row.minutes < MIN_MINUTES_FOR_PER_90 && (
        <p className="text-[12px] leading-relaxed text-text-primary/45">
          Per-90 rates appear once he has played {MIN_MINUTES_FOR_PER_90}{" "}
          minutes — three full matches — so a small sample cannot print the
          loudest number on the page.
        </p>
      )}
    </div>
  );
}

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
        bgColor="#0a0a0a"
        exportContext={
          <>
            <span>{playerName}</span>
            <span>·</span>
            <span>{teamName}</span>
            <span>·</span>
            <span>{profile.position}</span>
          </>
        }
      >
        <h2 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-text-muted">
          Fantasy Premier League
        </h2>

        <div
          className="overflow-hidden rounded-[var(--radius-card)] border border-(--league-hairline)"
          style={{ background: "#0a0a0a" }}
        >
          {/* The brand rule. A 2px gradient is the loudest the palette gets to
              be at this size, and it carries no text, so the sub-4.5:1 members
              are used exactly where they are safe. */}
          <div
            className="h-0.5 w-full"
            style={{ background: "var(--league-gradient)" }}
          />

          <div className="bg-(--league-wash) p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {/* FPL's registered position, which may disagree with the
                  PositionCard below the radar — a converted wing-back is a DEF
                  in the game however far forward he plays. Both facts are true
                  and the disagreement is interesting, so the pill names whose
                  position this is rather than hiding behind "position". */}
              <span
                className="rounded-[var(--radius-badge)] bg-league-primary px-2 py-1 font-mono text-[11px] font-bold tracking-[1px] text-league-contrast"
                title="The position FPL has him registered in — which is what the game pays him by"
              >
                {profile.position}
              </span>
              <span className="font-mono text-[11px] uppercase tracking-[1px] text-text-primary/40">
                {profile.seasonLabel}
              </span>
              {profile.mode === "past" && (
                <span className="font-mono text-[11px] uppercase tracking-[1px] text-text-primary/30">
                  · Completed season
                </span>
              )}
            </div>

            {profile.mode === "current" ? (
              <CurrentBody profile={profile} />
            ) : (
              <PastSeasonBody profile={profile} />
            )}
          </div>
        </div>
      </Shareable>
    </section>
  );
}
