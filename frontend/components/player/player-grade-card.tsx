import { TIER_COLOUR, tierFor } from "@/lib/utils/wc/grades";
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
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.05] bg-text-primary/[0.02] overflow-hidden">
      {/* Headline */}
      <div
        className="flex items-center gap-4 px-4 py-4"
        style={{
          background: `linear-gradient(90deg, ${colour}14 0%, transparent 70%)`,
        }}
      >
        <div className="shrink-0 text-center">
          <div
            className="font-mono text-[32px] font-black leading-none tabular-nums"
            style={{ color: colour }}
          >
            {grades.overall}
          </div>
          <div
            className="font-mono text-[11px] uppercase tracking-wide mt-1"
            style={{ color: `${colour}CC` }}
          >
            {grades.tier}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-mono text-[11px] uppercase tracking-[2px] text-text-primary/25 mb-1">
            Flickstat Grade
          </p>
          <p className="text-[13px] text-text-primary/60 leading-snug">
            Measured against{" "}
            <span className="text-text-primary/85 font-semibold">
              {roleSize} {peerLabel}
            </span>{" "}
            in the same competition.
          </p>
          <p className="text-[12px] text-text-primary/30 mt-1">
            {minutes.toLocaleString()} minutes
          </p>
        </div>
      </div>

      {/* Aspect breakdown — the working behind the number */}
      <div className="px-4 pb-4 pt-1 space-y-2.5">
        {aspects.map((a) => (
          <AspectBar key={a.key} label={a.label} score={a.score} />
        ))}
      </div>

      <p className="text-[12px] text-text-primary/25 px-4 pb-14 leading-relaxed">
        Each aspect is a weighted blend of per-90 percentiles against players
        in the same role — strikers against strikers, centre-backs against
        centre-backs. The overall weights those aspects by what the role is
        for.
      </p>
    </div>
  );
}

function AspectBar({ label, score }: { label: string; score: number }) {
  // Aspect scores are themselves percentiles, so the bar width IS the value
  // — no rescaling, and no chance of the bar disagreeing with the number.
  //
  // Colour comes from tierFor() rather than thresholds restated here. An
  // inlined copy would be a second definition of what "Elite" means, free to
  // drift from the one the leaderboards and tier list use.
  const colour = TIER_COLOUR[tierFor(score)];

  return (
    <div className="flex items-center gap-3">
      <span className="text-[12px] text-text-primary/45 w-[92px] shrink-0">
        {label}
      </span>
      <div className="flex-1 h-[6px] rounded-full bg-text-primary/[0.06] overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.max(2, score)}%`, background: colour }}
        />
      </div>
      <span
        className="font-mono text-[12px] font-semibold tabular-nums w-7 text-right"
        style={{ color: colour }}
      >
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
      <p className="font-mono text-[11px] uppercase tracking-[2px] text-text-primary/25 mb-1.5">
        Flickstat Grade
      </p>
      <p className="text-[13px] text-text-primary/40 leading-relaxed">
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
