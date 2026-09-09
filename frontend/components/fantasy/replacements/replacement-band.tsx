import type { FplCandidate } from "@/lib/queries/fpl-team";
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

function priceRange(rows: FplCandidate[]): string | null {
  if (rows.length === 0) return null;
  const prices = rows.map((r) => r.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  return lo === hi
    ? `£${lo.toFixed(1)}m`
    : `£${lo.toFixed(1)}m – £${hi.toFixed(1)}m`;
}

export function FplReplacementBand({
  heading,
  explanation,
  emptyMessage,
  rows,
  outgoingRow,
  outgoingSlug,
  positionShort,
}: {
  heading: string;
  /** Why this band exists, as a sentence. Shown under the heading. */
  explanation: string;
  /** What to say when there is nothing here. */
  emptyMessage: string;
  rows: FplCandidate[];
  outgoingRow: FplCandidate | null;
  outgoingSlug: string | null;
  positionShort: string;
}) {
  const noun = POSITION_PLURAL[positionShort] ?? "players";
  const range = priceRange(rows);

  return (
    <section className="mt-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-[15px] font-semibold text-text-primary/90">
          {heading}
        </h3>
        {rows.length > 0 && (
          <p className="font-mono text-[12px] tracking-[0.04em] text-text-primary/40">
            {rows.length} {noun}
            {range ? ` · ${range}` : ""}
          </p>
        )}
      </div>

      <p className="mt-1 max-w-[68ch] text-[13px] leading-relaxed text-text-primary/50">
        {explanation}
      </p>

      <div className="mt-3">
        {rows.length === 0 ? (
          <p className="rounded-[12px] border border-dashed border-text-primary/[0.09] px-4 py-6 text-center text-[13px] text-text-primary/45">
            {emptyMessage}
          </p>
        ) : (
          <FplReplacementTable
            rows={rows}
            outgoingRow={outgoingRow}
            outgoingSlug={outgoingSlug}
            caption={`${heading}. ${explanation}`}
          />
        )}
      </div>
    </section>
  );
}
