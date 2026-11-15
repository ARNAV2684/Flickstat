import type { ReactNode } from "react";
import type { FplCandidate, FplCandidateBand } from "@/lib/queries/fpl-team";
import { FplReplacementTable } from "./replacement-table";

/**
 * One heading, one sentence of explanation, one table.
 *
 * Rendered twice — once for what the manager can afford now, once for what
 * £0.1/0.2/0.5m more would reach. Two calls to one component rather than two
 * components, because the only differences are the words and the rows, and a
 * "stretch band" that formatted a price differently from the band above it
 * would be a bug nobody would notice for a month.
 *
 * EMPTY IS A REAL OUTCOME AND GETS A SENTENCE, NOT A BLANK TABLE. A 4.0
 * goalkeeper with nothing in the bank genuinely has nobody below him, and an
 * empty grid with headers reads as a failed request. The sentence says which
 * of the two it is.
 *
 * THE TWO BANDS ARRIVE SEPARATELY NOW — one request each — so this renders
 * its own waiting and failed states rather than relying on the section's. The
 * affordable band is drawn the moment it lands; the stretch band below it may
 * still be on its way, or be the only thing refetching after a reach-toggle
 * click.
 */

const POSITION_PLURAL: Record<string, string> = {
  GKP: "goalkeepers",
  DEF: "defenders",
  MID: "midfielders",
  FWD: "forwards",
};

/**
 * The band's price spread, from the WHOLE band.
 *
 * The response carries every candidate, so `priceMin`/`priceMax` describe the
 * full set and do not move as the table reveals batches or re-sorts.
 */
function priceRange(band: FplCandidateBand): string | null {
  const { priceMin: lo, priceMax: hi } = band;
  if (lo == null || hi == null) return null;
  return lo === hi
    ? `£${lo.toFixed(1)}m`
    : `£${lo.toFixed(1)}m – £${hi.toFixed(1)}m`;
}

export function FplReplacementBand({
  heading,
  explanation,
  emptyMessage,
  band,
  isStale = false,
  failure = null,
  outgoingRow,
  outgoingSlug,
  positionShort,
  showScrollHint = false,
  suggestedGroups = false,
}: {
  /**
   * Divide the default "Suggested" order into its three groups — suggested
   * in, everyone else who can be bought, ruled out or not allowed. Set on the
   * affordable band only: every row in the stretch band needs more money, so
   * "can be bought" would be the wrong word there.
   */
  suggestedGroups?: boolean;
  heading: string;
  /** Why this band exists, as a sentence. Shown under the heading. */
  explanation: string;
  /** What to say when there is nothing here. */
  emptyMessage: string;
  /**
   * Every candidate in the band, or null while the first response for it is
   * still on its way. While a DIFFERENT band is loading in its place (a new
   * reach step), the previous one is passed with `isStale` instead, so the
   * table stays on screen rather than collapsing to a skeleton.
   */
  band: FplCandidateBand | null;
  /** The rows on screen are not the ones asked for yet. */
  isStale?: boolean;
  /** Set when this band's request failed — said in place of the table. */
  failure?: string | null;
  outgoingRow: FplCandidate | null;
  outgoingSlug: string | null;
  positionShort: string;
  /**
   * Say, on phones only, that the table scrolls sideways.
   *
   * THE HIGHEST-RISK THING IN THE MOBILE FLOW (§9.1 of
   * FPL_MOBILE_TEAM_FLOW_PLAN.md). The table is thirty columns wide with the
   * player pinned left and the action pinned right, which works on a phone —
   * but nothing on screen says the middle moves, and a reader who does not
   * discover that sees a four-column table and concludes we show less than FPL
   * does. One line of text is the cheap mitigation; if a real device says it is
   * not enough, the answer is a card list driven by `REPLACEMENT_COLUMNS`, not
   * a louder hint.
   *
   * Set on the first band only. Both bands scroll the same way, and saying so
   * twice on one screen reads as an apology for the design.
   */
  showScrollHint?: boolean;
}) {
  const noun = POSITION_PLURAL[positionShort] ?? "players";
  // A failure replaces whatever was on screen: rows from another reach step
  // under this step's heading would be the wrong list, stated confidently.
  const shown = failure ? null : band;
  const total = shown?.total ?? 0;
  const range = shown ? priceRange(shown) : null;

  let body: ReactNode;
  if (failure) {
    body = (
      <p className="rounded-[12px] border border-dashed border-text-primary/[0.09] px-4 py-6 text-center text-[13px] text-text-primary/45">
        {failure}
      </p>
    );
  } else if (shown === null) {
    // Roughly a ten-row table, so the page does not jump when it lands.
    body = (
      <div
        aria-hidden="true"
        className="h-[320px] animate-pulse rounded-[12px] border border-text-primary/[0.06] bg-text-primary/[0.015] motion-reduce:animate-none"
      />
    );
  } else if (shown.total === 0) {
    body = (
      <p className="rounded-[12px] border border-dashed border-text-primary/[0.09] px-4 py-6 text-center text-[13px] text-text-primary/45">
        {emptyMessage}
      </p>
    );
  } else {
    body = (
      <FplReplacementTable
        rows={shown.rows}
        outgoingRow={outgoingRow}
        outgoingSlug={outgoingSlug}
        caption={`${heading}. ${explanation}`}
        groupLabels={
          suggestedGroups
            ? ["Suggested in", `All other ${noun}`, "Ruled out or not allowed"]
            : undefined
        }
      />
    );
  }

  return (
    <section
      className="mt-6"
      aria-busy={isStale || (shown === null && !failure)}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-[15px] font-semibold text-text-primary/90">
          {heading}
        </h3>
        {total > 0 && (
          <p className="font-mono text-[12px] tracking-[0.04em] text-text-primary/40">
            {total} {noun}
            {range ? ` · ${range}` : ""}
          </p>
        )}
      </div>

      <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-text-primary/50">
        {explanation}
      </p>

      {showScrollHint && total > 0 && (
        <p
          aria-hidden="true"
          className="mt-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[1px] text-text-primary/35 lg:hidden"
        >
          <span>Scroll the table sideways for every stat</span>
          <span>&rarr;</span>
        </p>
      )}

      <div
        className={`mt-3 transition-opacity duration-150 motion-reduce:transition-none ${
          isStale ? "opacity-60" : ""
        }`}
      >
        {body}
      </div>
    </section>
  );
}
