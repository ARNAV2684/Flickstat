import type { FplReplacementRequest } from "@/lib/actions/fpl-replacements";
import type { FplCandidate, FplCandidatePage } from "@/lib/queries/fpl-team";
import type { ReplacementBand } from "@/lib/utils/fpl-replacements";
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
 */

const POSITION_PLURAL: Record<string, string> = {
  GKP: "goalkeepers",
  DEF: "defenders",
  MID: "midfielders",
  FWD: "forwards",
};

/**
 * The band's price spread, from the SET rather than from the page.
 *
 * `priceMin`/`priceMax` are window aggregates the RPC computes over every
 * matching candidate (0124), which is the only way this sentence can be true:
 * the table below holds twenty rows, and taking the range off those would
 * rewrite the heading on every "load more" and on every re-sort.
 */
function priceRange(page: FplCandidatePage): string | null {
  const { priceMin: lo, priceMax: hi } = page;
  if (lo == null || hi == null) return null;
  return lo === hi
    ? `£${lo.toFixed(1)}m`
    : `£${lo.toFixed(1)}m – £${hi.toFixed(1)}m`;
}

export function FplReplacementBand({
  heading,
  explanation,
  emptyMessage,
  page,
  band,
  request,
  outgoingRow,
  outgoingSlug,
  positionShort,
  showScrollHint = false,
}: {
  heading: string;
  /** Why this band exists, as a sentence. Shown under the heading. */
  explanation: string;
  /** What to say when there is nothing here. */
  emptyMessage: string;
  /** The first page of this band, and the totals describing the whole of it. */
  page: FplCandidatePage;
  /** Which band this is — passed on so the table can ask for more of it. */
  band: ReplacementBand;
  request: FplReplacementRequest;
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
  const range = priceRange(page);

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-[15px] font-semibold text-text-primary/90">
          {heading}
        </h3>
        {page.total > 0 && (
          <p className="font-mono text-[12px] tracking-[0.04em] text-text-primary/40">
            {page.total} {noun}
            {range ? ` · ${range}` : ""}
          </p>
        )}
      </div>

      <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-text-primary/50">
        {explanation}
      </p>

      {showScrollHint && page.total > 0 && (
        <p
          aria-hidden="true"
          className="mt-2 flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-[1px] text-text-primary/35 lg:hidden"
        >
          <span>Scroll the table sideways for every stat</span>
          <span>&rarr;</span>
        </p>
      )}

      <div className="mt-3">
        {page.total === 0 ? (
          <p className="rounded-[12px] border border-dashed border-text-primary/[0.09] px-4 py-6 text-center text-[13px] text-text-primary/45">
            {emptyMessage}
          </p>
        ) : (
          <FplReplacementTable
            page={page}
            band={band}
            request={request}
            outgoingRow={outgoingRow}
            outgoingSlug={outgoingSlug}
            caption={`${heading}. ${explanation}`}
          />
        )}
      </div>
    </section>
  );
}
