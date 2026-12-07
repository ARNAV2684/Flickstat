import { TIER_COLOUR, TIER_FLOORS, tierFor } from "@/lib/utils/wc/grades";
import type { PlayerRoleGrade } from "@/lib/queries/grades";

/**
 * Flickstat Grade for a single player, with the aspects behind it.
 *
 * The number alone is a claim without evidence, so the aspect bars are not
 * decoration — they are the working. A striker graded 77 should be able to
 * show that it came from Finishing 96 and not from a flattering average.
 *
 * Role is stated prominently because it is what the grade is measured
 * against. "77" means nothing; "77, striker, measured against 51 strikers"
 * is a claim someone can argue with, which is the point.
 *
 * Server component — no interaction.
 */

// There was a THIN_SAMPLE_MINUTES = 900 here, and a caveat line that rendered
// when a graded player fell under it. Migration 0113 put that same 900 into
// mv_player_radar's WHERE clause, so every player who reaches this card now
// clears it by construction and the caveat could never fire again. Removed
// rather than left in place: a dead branch guarding against a state the data
// no longer permits reads like a live safeguard to whoever edits this next.
// ── Tier colour, made legible in both themes ────────────────────────────────
//
// TIER_COLOUR was picked for the dark page: Elite gold (#F5C518) and the Solid
// grey sit at ~1.5:1 on the light theme's paper, so a "97" in gold there is
// barely a number. Rather than a second palette, each element sets `--c` to
// its tier colour and these classes resolve an ink from it: the colour as-is
// in dark mode, and in light mode the same hue pulled toward the theme's own
// ink (`--color-text-primary`), not toward an arbitrary black.
const INK =
  "[--ink:color-mix(in_oklab,var(--c)_70%,var(--color-text-primary))] dark:[--ink:var(--c)]";
const FILL =
  "[--fill:color-mix(in_oklab,var(--c)_85%,var(--color-text-primary))] dark:[--fill:var(--c)]";

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

export function PlayerGradeCard({ grade }: { grade: PlayerRoleGrade }) {
  const { grades, role, roleSize, minutes } = grade;
  const colour = TIER_COLOUR[grades.tier];

  const aspects = [...grades.aspects].sort((a, b) => b.score - a.score);

  // Every role pluralises with a plain "s" (Strikers, Wingers, Centre-Backs,
  // Goalkeepers, Defensive Midfielders), so this needs no cleverness — and
  // it must be built as ONE expression, or JSX inserts whitespace between
  // the noun and its suffix and renders "51 striker s".
  const peerLabel = `${role.toLowerCase()}s`;

  return (
    <div
      className={`${INK} relative overflow-hidden rounded-card border border-text-primary/[0.07] bg-bg-card/60 dark:bg-text-primary/2.5 shadow-2xl shadow-greys-950/6 dark:shadow-greys-950/50`}
      style={{ "--c": colour } as CSSVars}
    >
      {/* Depth: a tier-coloured wash pooled behind the numeral, and a hairline
          along the top edge that fades out — the card reads as the page's
          verdict rather than one more stat panel. Both are decoration only. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 55% 85% at 0% 0%, ${colour}24, transparent 70%), radial-gradient(ellipse 40% 60% at 8% 100%, ${colour}0c, transparent 70%)`,
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background: `linear-gradient(90deg, ${colour} 0%, ${colour}66 35%, transparent 75%)`,
        }}
      />

      <div className="relative grid md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* ── The verdict ─────────────────────────────────────────────── */}
        <section
          aria-label="Overall grade"
          className="flex flex-col px-5 pt-5 pb-6 md:px-7 md:pt-6 md:pb-7"
        >
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-text-primary/45">
            Flickstat Grade
          </p>

          <div className="mt-3 flex items-end gap-4">
            <span
              className="font-sans font-extrabold leading-[0.8] tracking-[-0.045em] tabular-nums text-[80px] md:text-[104px] text-(--ink)"
              aria-label={`${grades.overall} out of 100`}
            >
              {grades.overall}
            </span>
            <div className="flex flex-col items-start gap-2 pb-1">
              <span
                className="rounded-full border px-2.5 py-0.75 font-mono text-[12px] font-bold uppercase tracking-[0.14em] text-(--ink)"
                style={{ borderColor: `${colour}59`, background: `${colour}1f` }}
              >
                {grades.tier}
              </span>
              <span className="text-[13px] font-semibold text-text-primary/75">
                {role}
              </span>
            </div>
          </div>

          <p className="mt-5 text-[13px] leading-snug text-text-primary/60">
            Measured against{" "}
            <span className="font-semibold text-text-primary/90">
              {roleSize} {peerLabel}
            </span>{" "}
            in the same competition.
          </p>
          <p className="mt-1 text-[12px] tabular-nums text-text-primary/45">
            {minutes.toLocaleString()} minutes played
          </p>

          <TierScale overall={grades.overall} />
        </section>

        {/* ── The working ─────────────────────────────────────────────── */}
        <section
          aria-label="What the grade is built from"
          className="border-t border-text-primary/[0.07] px-5 pt-5 pb-5 md:border-t-0 md:border-l md:px-7 md:pt-6"
        >
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h3 className="font-mono text-[11px] font-normal uppercase tracking-[0.22em] text-text-primary/45">
              Built from
            </h3>
            <p className="flex items-center gap-3 text-[12px] text-text-primary/45">
              <span>Percentile vs {peerLabel}</span>
              <span className="flex items-center gap-1.5">
                <span aria-hidden className="h-3 w-px bg-text-primary/35" />
                Median
              </span>
            </p>
          </div>
          <div className="space-y-3.5">
            {aspects.map((a, i) => (
              <AspectBar key={a.key} label={a.label} score={a.score} lead={i === 0} />
            ))}
          </div>
        </section>
      </div>

      {/* Right padding keeps the copy clear of Shareable's share button,
          which is absolutely placed in this corner. */}
      <p className="relative border-t border-text-primary/[0.07] px-5 py-4 pr-16 text-[12px] leading-relaxed text-text-primary/45 md:px-7 md:pr-16">
        Each aspect is a weighted blend of per-90 percentiles against players
        in the same role — strikers against strikers, centre-backs against
        centre-backs. The overall weights those aspects by what the role is
        for.
      </p>
    </div>
  );
}

/**
 * Where the overall sits on the five tier bands, drawn from TIER_FLOORS so
 * the bands are the same thresholds tierFor() labels with. It answers the
 * question the bare tier word leaves open: a 63 and a 77 are both "Strong",
 * and only one of them is a point off Excellent.
 */
function TierScale({ overall }: { overall: number }) {
  const bands = [...TIER_FLOORS].reverse().map((t, i, all) => ({
    tier: t.tier,
    min: t.min,
    max: all[i + 1]?.min ?? 100,
  }));
  const current = tierFor(overall);
  const next = bands.find((b) => b.min > overall);
  const pos = Math.min(100, Math.max(0, overall));

  return (
    <div className="mt-auto pt-6">
      <div className="relative">
        <div className="flex h-2 gap-0.75" aria-hidden>
          {bands.map((b) => {
            const on = b.tier === current;
            return (
              <div
                key={b.tier}
                className={`${FILL} h-full first:rounded-l-full last:rounded-r-full`}
                style={
                  {
                    "--c": TIER_COLOUR[b.tier],
                    width: `${b.max - b.min}%`,
                    background: on ? "var(--fill)" : `${TIER_COLOUR[b.tier]}33`,
                  } as CSSVars
                }
              />
            );
          })}
        </div>
        {/* Marker: a ring in the page colour so it separates from the band
            it sits on, whichever band that is. */}
        <div
          aria-hidden
          className="absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-bg-primary bg-(--ink) shadow-md shadow-greys-950/30"
          style={{ left: `${pos}%` }}
        />
      </div>

      <div className="relative mt-2 h-4 font-mono text-[11px] tabular-nums text-text-primary/35" aria-hidden>
        {bands.slice(1).map((b) => (
          <span key={b.tier} className="absolute -translate-x-1/2" style={{ left: `${b.min}%` }}>
            {b.min}
          </span>
        ))}
      </div>

      <p className="mt-1.5 text-[12px] text-text-primary/55">
        {next ? (
          <>
            <span className="font-mono font-semibold tabular-nums text-text-primary/85">
              {next.min - overall}
            </span>{" "}
            {next.min - overall === 1 ? "point" : "points"} from {next.tier}
          </>
        ) : (
          <>Top band — {current} is the highest tier</>
        )}
      </p>
    </div>
  );
}

function AspectBar({
  label,
  score,
  lead,
}: {
  label: string;
  score: number;
  /** The strongest aspect, set a step brighter so the eye lands on it first. */
  lead: boolean;
}) {
  // Aspect scores are themselves percentiles, so the bar width IS the value
  // — no rescaling, and no chance of the bar disagreeing with the number.
  //
  // Colour comes from tierFor() rather than thresholds restated here. An
  // inlined copy would be a second definition of what "Elite" means, free to
  // drift from the one the leaderboards and tier list use.
  const colour = TIER_COLOUR[tierFor(score)];

  return (
    <div
      className={`${INK} ${FILL} grid grid-cols-[104px_minmax(0,1fr)_32px] items-center gap-3`}
      style={{ "--c": colour } as CSSVars}
    >
      <span
        className={`text-[13px] ${lead ? "font-semibold text-text-primary/90" : "text-text-primary/60"}`}
      >
        {label}
      </span>
      <div className="relative h-2 rounded-full bg-text-primary/[0.07]">
        <div
          className="h-full rounded-full bg-(--fill)"
          style={{ width: `${Math.max(2, score)}%` }}
        />
        {/* Role median. Percentiles put it at 50 by definition. */}
        <span aria-hidden className="absolute -top-0.75 left-1/2 h-3.5 w-px bg-text-primary/30" />
      </div>
      <span className="text-right font-mono text-[14px] font-bold tabular-nums text-(--ink)">
        {score}
      </span>
    </div>
  );
}

/**
 * Shown instead of the card when there is no grade for the selected season.
 *
 * There are two reasons that happens and they read completely differently to
 * whoever is on the page, so this takes the player's minutes and says which
 * one applies. It previously asserted the rarer of the two unconditionally:
 *
 *   - NOT ENOUGH MINUTES. The common case, and near-universal early in a
 *     season. Percentiles are per-90 rates, so they are computed only above
 *     the season's minutes floor; below it there is no row to grade. Telling
 *     someone their position "doesn't map cleanly to a single role" when the
 *     real answer is "come back in six games" is just wrong.
 *   - NO PLACEABLE ROLE. About a dozen players a season have a recorded
 *     position that is a WhoScored composite string ("Defender (Left,
 *     Right), Midfielder (Right)"). normalize_player_role() refuses to guess.
 *
 * A third case — a role pool below MIN_PERCENTILE_POOL — is folded into the
 * minutes message, because it only arises when the season is too young for
 * twenty players to have qualified, which is the same thing in practice.
 *
 * Either way this says so rather than rendering a zero that looks like a
 * verdict.
 */
export function PlayerGradeUnavailable({
  minutes,
  minutesFloor,
}: {
  /** Minutes in the season being displayed; omit if unknown. */
  minutes?: number | null;
  /**
   * The bar in force for that competition-season. Passed in rather than
   * imported: since migration 0115 it moves with the season, so a hardcoded
   * figure here would confidently state a threshold that was never applied.
   */
  minutesFloor?: number | null;
}) {
  const shortOfMinutes =
    minutes != null && minutesFloor != null && minutes < minutesFloor;

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.015] px-4 py-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-text-primary/45 mb-1.5">
        Flickstat Grade
      </p>
      <p className="text-[13px] text-text-primary/60 leading-relaxed">
        {shortOfMinutes ? (
          <>
            Not enough minutes yet — {minutes} of {minutesFloor} this season. A
            grade is a percentile rank built from per-90 rates, and over a
            handful of appearances those rates say more about the sample than
            the player.
          </>
        ) : (
          <>
            No grade yet — either too few players share this role so far this
            season for a rank to mean anything, or this player&apos;s recorded
            position doesn&apos;t map cleanly to a single role. Grading someone
            against the wrong peers, or against four of them, would be worse
            than not grading them at all.
          </>
        )}
      </p>
    </div>
  );
}
