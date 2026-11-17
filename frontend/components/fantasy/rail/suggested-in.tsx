"use client";

import type { FplCandidate } from "@/lib/queries/fpl-team";
import type { AffordableResult } from "../replacements/player-replace-api";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import {
  formatNetTransfers,
  netTransfers,
  pickSuggestedIn,
} from "@/lib/utils/fpl-suggest";
import { fplFlag } from "../fpl-squad-signals";
import { useFplSelection } from "../replacements/selection-context";
import { FplPlayerPhoto } from "../fpl-player-photo";

/**
 * "Suggested in" — up to five replacements the composite score puts forward.
 *
 * WHO MAKES THE LIST is decided entirely by `pickSuggestedIn` (net transfers,
 * form, last three gameweeks' points, next three gameweeks' fixtures — see
 * `lib/utils/fpl-suggest.ts`). This component only draws the answer and never
 * shows the score: §10 rules out verdict numbers, so each pick carries its
 * strongest input as a plain fact instead.
 *
 * NOBODY CLEARING THE BAR IS SAID IN WORDS. The closest options are shown
 * under a heading that does not call them suggestions.
 *
 * EACH PICK IS A BUTTON. Pressing one opens the head-to-head in the rail
 * (`onCompare`); pointing at or focusing one previews him on the pitch, in the
 * selected player's slot, through the selection context's `hover`. Leaving the
 * row clears the preview, so it never outlives the pointer.
 */

const PLURAL: Record<string, string> = {
  GKP: "goalkeepers",
  DEF: "defenders",
  MID: "midfielders",
  FWD: "forwards",
};

function Silhouette({ clubShort }: { clubShort: string }) {
  return (
    <span className="flex size-full items-center justify-center font-mono text-[11px] font-bold text-text-primary/80">
      {clubShort}
    </span>
  );
}

export function FplSuggestedIn({
  rows,
  outgoingElementId,
  position,
  onCompare,
  size = "md",
}: {
  /** The affordable band, the fifteen already removed. */
  rows: FplCandidate[];
  outgoingElementId: number;
  position: string;
  /** Open the head-to-head against this candidate. */
  onCompare: (candidate: FplCandidate) => void;
  /** `lg` is the desktop rail: bigger avatars and type. */
  size?: "md" | "lg";
}) {
  const lg = size === "lg";
  const { picks, belowBar, leftOut } = pickSuggestedIn(rows, outgoingElementId);
  const { setHover } = useFplSelection();
  const plural = PLURAL[position] ?? "players";

  // Nothing scorable at all — the migration not applied yet, or a position
  // with no qualified players under this budget. Say it, briefly.
  if (picks.length === 0) {
    return (
      <p className="text-[12px] leading-relaxed text-text-primary/60">
        No {plural} in budget have enough minutes this season to suggest yet.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {belowBar && (
        <p className="text-[12px] leading-relaxed text-text-primary/60">
          No {plural} in budget clear the bar this week — closest options:
        </p>
      )}

      <ul className="grid grid-cols-5 gap-1 pt-1" onMouseLeave={() => setHover(null)}>
        {picks.map(({ row, reason }) => {
          const flag = fplFlag(row);
          const net = netTransfers(row);
          const colour = row.team_colour ? lightenIfVisible(row.team_colour) : null;
          const label = [
            `${row.web_name}, ${row.club_short}, £${row.price.toFixed(1)}m`,
            reason,
            flag ? `${flag.label} · ${flag.text}` : "",
          ]
            .filter(Boolean)
            .join(". ");

          return (
            <li key={row.fpl_element_id} className="min-w-0">
              <button
                type="button"
                data-suggest-id={row.fpl_element_id}
                onClick={() => {
                  setHover(null);
                  onCompare(row);
                }}
                onMouseEnter={() => setHover(row)}
                onFocus={() => setHover(row)}
                onBlur={() => setHover(null)}
                aria-label={`Compare with ${label}`}
                title={label}
                className="group flex w-full min-w-0 cursor-pointer flex-col items-center gap-1 rounded-[10px] px-0.5 pb-1 pt-1.5 transition-colors duration-150 hover:bg-text-primary/[0.05] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
              >
              <span className="relative">
                <span
                  className={`block ${lg ? "size-[60px]" : "size-[52px]"} rounded-full p-[2px] ${
                    belowBar ? "bg-text-primary/15" : "bg-orange-500"
                  }`}
                >
                  <span
                    className="relative block size-full overflow-hidden rounded-full border-2 border-bg-primary bg-text-primary/[0.06]"
                    style={
                      colour
                        ? { background: `linear-gradient(180deg, ${colour}66, ${colour}22)` }
                        : undefined
                    }
                  >
                    {row.fpl_code > 0 || row.photo_url ? (
                      <FplPlayerPhoto
                        fplCode={row.fpl_code}
                        ourPhotoUrl={row.photo_url}
                        positionShort={row.position_short}
                      />
                    ) : (
                      <Silhouette clubShort={row.club_short} />
                    )}
                  </span>
                </span>

                {flag && (
                  <span
                    aria-hidden="true"
                    className={`absolute -right-2 -top-1 rounded-full px-1 font-mono text-[11px] font-bold leading-[15px] text-greys-950 ring-2 ring-bg-primary ${
                      flag.level === "out" ? "bg-result-loss" : "bg-result-draw"
                    }`}
                  >
                    {flag.text}
                  </span>
                )}

                {net > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-bg-elevated px-1.5 font-mono text-[11px] font-bold leading-[15px] text-text-primary/85 ring-2 ring-bg-primary"
                  >
                    {formatNetTransfers(net)}
                  </span>
                )}
              </span>

              <span className={`mt-1.5 max-w-full truncate font-semibold text-text-primary/90 ${lg ? "text-[14px]" : "text-[12px]"}`}>
                {row.web_name}
              </span>
              <span className={`font-mono tabular-nums text-text-primary/60 ${lg ? "text-[13px]" : "text-[12px]"}`}>
                £{row.price.toFixed(1)}m
              </span>
              <span className={`max-w-full truncate leading-tight text-text-primary/60 ${lg ? "text-[13px]" : "text-[12px]"}`}>
                {reason}
              </span>
              </button>
            </li>
          );
        })}
      </ul>

      {leftOut.length > 0 && (
        <p className="flex items-start gap-2 border-t border-text-primary/[0.06] pt-2 text-[12px] leading-snug text-text-primary/70">
          <span aria-hidden="true" className="mt-[5px] size-1.5 shrink-0 rounded-full bg-result-loss" />
          <span>
            Left out:{" "}
            {leftOut
              .map((r) => {
                const why = (r.news ?? "").split(/[,–-]/)[0].trim().toLowerCase();
                return `${r.web_name} (${why ? `${why}, ` : ""}out)`;
              })
              .join(", ")}
          </span>
        </p>
      )}
    </div>
  );
}

/**
 * "Suggested in" in its box: the heading, the budget, and the five avatars —
 * or a skeleton while the affordable band is on its way, or the reason it
 * cannot come. Shared by the desktop rail and the phone's dossier sheet, so
 * the two surfaces cannot drift apart.
 */
export function FplSuggestedInBox({
  band,
  elementId,
  position,
  onCompare,
}: {
  /** The affordable band, or null while it loads. */
  band: AffordableResult | null;
  elementId: number;
  position: string;
  onCompare: (candidate: FplCandidate) => void;
}) {
  const ok = band !== null && band.state === "ok" ? band.data : null;

  return (
    <div className="flex flex-col gap-2 rounded-[12px] border border-text-primary/[0.08] bg-text-primary/[0.02] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/75">
          Suggested in
        </span>
        {ok && (
          <span className="font-mono text-[12px] tabular-nums text-text-primary/55">
            budget £{ok.budget.toFixed(1)}m
          </span>
        )}
      </div>

      <FplSuggestedInBody
        band={band}
        elementId={elementId}
        position={position}
        onCompare={onCompare}
      />
    </div>
  );
}

/**
 * The five avatars, or a skeleton while the band loads, or why it cannot —
 * without the box or the heading. The desktop rail draws its own heading row
 * (so "Suggested in" can take focus on the way back from a comparison) and
 * sits this straight on the panel; the box above wraps it for the phone.
 */
export function FplSuggestedInBody({
  band,
  elementId,
  position,
  onCompare,
  size = "md",
}: {
  /** The affordable band, or null while it loads. */
  band: AffordableResult | null;
  elementId: number;
  position: string;
  onCompare: (candidate: FplCandidate) => void;
  size?: "md" | "lg";
}) {
  const ok = band !== null && band.state === "ok" ? band.data : null;

  if (band === null) {
    return (
      <div aria-busy="true" className="grid grid-cols-5 gap-1 pt-1">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="flex animate-pulse flex-col items-center gap-1.5 motion-reduce:animate-none"
          >
            <div
              className={`${size === "lg" ? "size-[60px]" : "size-[52px]"} rounded-full bg-text-primary/[0.06]`}
            />
            <div className="h-2.5 w-10 rounded bg-text-primary/[0.05]" />
          </div>
        ))}
      </div>
    );
  }

  if (ok) {
    return (
      <FplSuggestedIn
        rows={ok.band.rows}
        outgoingElementId={elementId}
        position={position}
        onCompare={onCompare}
        size={size}
      />
    );
  }

  return (
    <p className="text-[12px] text-text-primary/60">
      {band.state === "unknown_player"
        ? "We don’t hold a profile for this player yet, so there is nothing to compare him with."
        : "We couldn’t load replacements just now. Choose him again in a moment."}
    </p>
  );
}
