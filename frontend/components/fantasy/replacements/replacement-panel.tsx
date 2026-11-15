import Link from "next/link";
import type {
  FplAffordableReplacements,
  FplCandidateBand,
} from "@/lib/queries/fpl-team";
import type { FplTeamParams, StretchStep } from "@/lib/utils/fpl-replacements";
import { FplReplacementBand } from "./replacement-band";
import { FplStretchStepToggle } from "./stretch-step-toggle";

/**
 * The stretch band as the section holds it: it arrives on its own request,
 * one per reach step, so it has its own waiting and failed states.
 */
export interface FplStretchBandState {
  /** The rows to draw — the asked-for step's, or the previous step's while
   *  that one loads. Null before any step has arrived. */
  band: FplCandidateBand | null;
  /** `band` belongs to a different step than the one asked for. */
  isStale: boolean;
  /** The asked-for step's request failed. */
  failed: boolean;
}

/**
 * Everything below the chip rail once a player is selected.
 *
 * Header strip → budget → the affordable band → the reach control → the
 * stretch band. That order is the reasoning order: who am I replacing, what
 * can I spend, who does that buy, and only then what would a little more buy.
 *
 * FULL WIDTH, spanning all three columns of the pitch grid. Thirty columns do
 * not fit in a 1fr side track — see §2.1 of the plan.
 */

function money(value: number): string {
  return `£${value.toFixed(1)}m`;
}

export function FplReplacementPanel({
  affordable: affordableResult,
  affordableIsStale = false,
  stretch,
  stretchStep,
  params,
}: {
  /** `band=affordable` — the header numbers and every affordable candidate. */
  affordable: FplAffordableReplacements;
  /** Those rows belong to a previous selection or gameweek still being
   *  replaced. */
  affordableIsStale?: boolean;
  stretch: FplStretchBandState;
  /**
   * The reach step the URL asks for — NOT the one on the stretch rows, which
   * may still be the previous step's while the new one loads. The heading and
   * the toggle follow the reader's click immediately; the rows catch up.
   */
  stretchStep: StretchStep;
  params: FplTeamParams;
}) {
  const {
    outgoing,
    outgoingRow,
    bank,
    budget,
    band: affordable,
    budgetIsOptimistic,
  } = affordableResult;
  // In tenths, for the same reason `replacementContext` counts in them:
  // 5.6 + 0.3 must be 5.9, not 5.8999999.
  const stretchCeiling = (Math.round(budget * 10) + Math.round(stretchStep * 10)) / 10;

  const fullName = outgoing.player_name ?? outgoing.web_name;

  return (
    <section
      // A landmark, so the table is reachable directly rather than by tabbing
      // through fifteen cards.
      //
      // `id="replacements"` USED TO BE HERE AND HAS MOVED OUT to
      // `FplReplacementsSection`'s two wrappers. This panel is now rendered
      // into either the page or the mobile drawer, and an id is a promise
      // about exactly one element — the section decides which shell is real
      // and puts the id there. The sheet's `aria-controls` still resolves.
      aria-label={`Replacements for ${fullName}`}
      // THE SEPARATOR IS DESKTOP CHROME. In the page this block follows the
      // chip rail and needs a rule and some air above it to read as a new
      // region; in the drawer it is the only thing there, under a header that
      // already has a border.
      className="lg:mt-8 lg:border-t lg:border-text-primary/[0.08] lg:pt-6"
    >
      {/* ── Who, and what he frees up ──
          HIDDEN BELOW `lg`, BECAUSE THE DRAWER'S HEADER ALREADY SAYS ALL OF
          IT — the name, the position and the budget, pinned where they survive
          every scroll position instead of sitting at the top of a long table.
          Repeating them here would be the first two hundred pixels of a panel
          whose whole problem on a phone is vertical room. */}
      <div className="hidden flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:flex">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-text-primary/35">
            Replacing
          </p>
          <h2 className="mt-1 flex flex-wrap items-baseline gap-x-3 text-[22px] font-semibold leading-tight text-text-primary">
            {fullName}
            <span className="font-mono text-[13px] font-bold uppercase tracking-[0.1em] text-text-primary/40">
              {outgoing.position_short} · {outgoing.club_short} ·{" "}
              {money(outgoing.price)}
            </span>
          </h2>

          {/* THE PROFILE LINK LIVES HERE NOW. On this page a click on the card
              selects instead of navigating, so the route to his profile has to
              exist somewhere deliberate — see §0.2 of the plan. */}
          {outgoing.slug && (
            <Link
              href={`/player/${outgoing.slug}`}
              className="mt-1.5 inline-flex cursor-pointer items-center gap-1 font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-text-primary/45 transition-colors duration-150 hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
            >
              View profile
              <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>

        <div className="text-right">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-text-primary/35">
            Budget
          </p>
          <p className="mt-1 font-mono text-[22px] font-bold leading-tight tabular-nums text-text-primary">
            {money(budget)}
          </p>
          <p className="mt-0.5 font-mono text-[12px] tabular-nums text-text-primary/40">
            {money(outgoing.price)} + {money(bank)} in the bank
          </p>
        </div>
      </div>

      {/* THE ASSUMPTION, STATED IN WORDS AND NOT HIDDEN BEHIND AN ASTERISK.
          FPL pays out the purchase price plus half of any rise since, and the
          purchase price lives on an endpoint that needs the user's FPL
          password. So the budget above assumes he sells at today's price,
          which is exact for a player who has not risen and generous for one
          who has. Only shown when he HAS risen — an unconditional disclaimer
          on a number that is usually exact trains people to ignore it. */}
      {budgetIsOptimistic && (
        <p className="mt-3 max-w-[74ch] rounded-[10px] border border-text-primary/[0.07] bg-text-primary/[0.02] px-3 py-2 text-[12.5px] leading-relaxed text-text-primary/50">
          This assumes he sells at his current {money(outgoing.price)}. He has
          risen since the season started, and FPL only gives back half of a rise
          that happened after you bought him — so your real budget may be up to
          £0.2m lower. The second table below covers exactly that gap.
        </p>
      )}

      {/* ── What that buys ── */}
      <FplReplacementBand
        heading="Can afford now"
        explanation={`Every ${outgoing.position_short} in the game at ${money(
          budget,
        )} or less, with the fourteen players already in your squad removed.`}
        emptyMessage={`Nothing in the game costs ${money(
          budget,
        )} or less at this position — he is already at the bottom of the market.`}
        band={affordable}
        isStale={affordableIsStale}
        outgoingRow={outgoingRow}
        outgoingSlug={outgoing.slug}
        positionShort={outgoing.position_short}
        // The first table a phone meets, and the only one that needs telling
        // that it scrolls sideways. Twice would be nagging.
        showScrollHint
        // Every buyable player, with the "Suggested in" picks ranked first.
        suggestedGroups
      />

      {/* The control sits between the two bands, directly above the one it
          governs: putting it at the top would imply it filtered both.

          THAT ARGUMENT IS A DESKTOP ARGUMENT AND DOES NOT SURVIVE A PHONE. On
          a 390px screen "between the bands" is a full table's scroll from
          where the reader forms the thought, so below `lg` the toggle lives in
          the drawer's header instead and this copy steps aside. One control,
          two positions, never both at once — the drawer's is `lg:hidden` by
          virtue of being in the drawer at all. */}
      <div className="mt-8 hidden lg:block">
        <FplStretchStepToggle params={params} active={stretchStep} />
      </div>

      <FplReplacementBand
        heading={`Needs ${money(stretchStep)} more`}
        explanation={`Free up ${money(
          stretchStep,
        )} anywhere else in your squad — a downgrade elsewhere, or a price rise — and these come into range too. Between ${money(
          budget,
        )} and ${money(stretchCeiling)}.`}
        emptyMessage={`No ${outgoing.position_short} sits in the ${money(
          budget,
        )}–${money(
          stretchCeiling,
        )} band. Try a wider reach above.`}
        band={stretch.band}
        isStale={stretch.isStale}
        failure={
          stretch.failed
            ? `We couldn't load the ${money(
                stretchStep,
              )} reach just now. Pick it again above in a moment.`
            : null
        }
        outgoingRow={outgoingRow}
        outgoingSlug={outgoing.slug}
        positionShort={outgoing.position_short}
      />
    </section>
  );
}
