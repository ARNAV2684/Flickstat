"use client";

import { ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState, type CSSProperties, type Ref } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { overBudgetBy } from "@/lib/utils/fpl-suggest";
import { FplPlayerPhoto } from "../fpl-player-photo";
import { fplFlag } from "../fpl-squad-signals";
import {
  compareHref as compareHrefFor,
  FPL_TRANSFERS_URL,
  headToHead,
  type HeadToHeadMetric,
} from "./head-to-head";
import styles from "./h2h-bars.module.css";

/**
 * Your player against one candidate, six numbers each, side by side.
 *
 * FACTS, NOT A VERDICT. The mockup's "X wins 4–2" becomes "ahead on 4 of 6",
 * and the money is stated beside it rather than folded in: FANTASY_UI_UX.md
 * §10 rules out verdicts, and whether £0.4m is worth one fewer bonus point is
 * the manager's call. A row where either side has no number is left out of
 * the count, and the count says how many rows it covers.
 *
 * WHO IS WHO IS SAID IN WORDS, NOT ONLY IN COLOUR. Your player is on the left
 * in orange (the selection colour everywhere on this page), the candidate on
 * the right in neutral, and both columns are headed by name. The winning value
 * in each row is bold and carries a visually-hidden "ahead".
 *
 * Drawn by the rail and by the phone's compare layer, so it knows nothing about
 * where it is: two rows in, a budget, and two optional actions out. The
 * replacements workspace counts the same six numbers (`head-to-head.ts`) but
 * draws every stat instead (`stat-columns.tsx`).
 *
 * THE BARS MOVE; THE NUMBERS DO NOT. They grow when the card opens and slide to
 * their new lengths when either player changes (`h2h-bars.module.css`). Don't
 * `key` the card or its rows by player: a remount would lose the old length.
 */

/** Each side's bar as a share of the longer one, 0–100. */
function barWidths(
  m: HeadToHeadMetric,
  a: number | null,
  b: number | null,
): [number, number] {
  const mag = (v: number | null) =>
    v == null ? null : m.magnitude ? m.magnitude(v) : v;
  const ma = mag(a);
  const mb = mag(b);
  // Net transfers can be negative: shift both so the lower sits at zero
  // rather than drawing a bar of negative length.
  const floor = Math.min(0, ma ?? 0, mb ?? 0);
  const sa = ma == null ? 0 : ma - floor;
  const sb = mb == null ? 0 : mb - floor;
  const top = Math.max(sa, sb);
  if (top <= 0) return [0, 0];
  return [(sa / top) * 100, (sb / top) * 100];
}

/** How far a bar is slid past the centre line, and its place in the cascade. */
function barStyle(slid: number, row: number): CSSProperties {
  return { "--bar-x": `${slid}%`, "--bar-row": row } as CSSProperties;
}

function money(value: number): string {
  return `£${value.toFixed(1)}m`;
}

function Face({ row, align }: { row: FplCandidate; align: "left" | "right" }) {
  const colour = row.team_colour ? lightenIfVisible(row.team_colour) : null;
  return (
    <div
      className={`flex min-w-0 items-center gap-2.5 ${
        align === "right" ? "flex-row-reverse text-right" : ""
      }`}
    >
      <span
        className={`relative size-11 shrink-0 overflow-hidden rounded-full ring-2 ${
          align === "left" ? "ring-orange-500" : "ring-text-primary/30"
        } bg-text-primary/[0.06]`}
        style={
          colour
            ? {
                background: `linear-gradient(180deg, ${colour}66, ${colour}22)`,
              }
            : undefined
        }
      >
        <FplPlayerPhoto
          fplCode={row.fpl_code}
          ourPhotoUrl={row.photo_url}
          positionShort={row.position_short}
        />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-label-medium text-text-primary">
          {row.web_name}
        </span>
        <span className="block truncate text-stat-xs text-text-primary/60">
          {row.club_short} · {money(row.price)}
        </span>
      </span>
    </div>
  );
}

/** "In budget" / "Needs +£0.3m" / the availability flag — his one tag. */
export function CandidateTags({
  candidate,
  budget,
  exceptionsOnly = false,
  className = "justify-end",
}: {
  candidate: FplCandidate;
  budget: number;
  /** Leave "In budget" out, where the list beside it already says so. */
  exceptionsOnly?: boolean;
  className?: string;
}) {
  const flag = fplFlag(candidate);
  const over = overBudgetBy(candidate, budget);
  if (exceptionsOnly && over <= 0 && !candidate.isClubBlocked && !flag) {
    return null;
  }
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`}>
      {over <= 0 ? (
        !exceptionsOnly && (
          <span className="rounded-full bg-result-win/10 px-2 py-0.5 text-stat-xs text-emerald-700 dark:text-result-win">
            In budget
          </span>
        )
      ) : (
        <span className="rounded-full bg-text-primary/[0.06] px-2 py-0.5 text-stat-xs text-text-primary/75">
          Needs +{money(over)}
        </span>
      )}
      {candidate.isClubBlocked && (
        <span className="rounded-full bg-result-loss/15 px-2 py-0.5 text-stat-xs text-red-700 dark:text-result-loss">
          Would be 4th {candidate.club_short}
        </span>
      )}
      {flag && (
        <span
          title={candidate.news ?? flag.label}
          className={`rounded-full px-2 py-0.5 text-stat-xs text-greys-950 ${
            flag.level === "out" ? "bg-result-loss" : "bg-result-draw"
          }`}
        >
          {flag.label} · {flag.text}
        </span>
      )}
    </div>
  );
}

export interface FplH2hCardProps {
  /** Your player, as a candidate row (the band's `outgoingRow`). */
  outgoing: FplCandidate;
  candidate: FplCandidate;
  /** Sale price + bank — what "In budget" is measured against. */
  budget: number;
  /** Cycle to the next candidate. Omitted when there is no next one. */
  onNext?: () => void;
  /** "3 of 41", for the Next button's label. */
  position?: { index: number; total: number };
  /** Focus lands here when the comparison opens. A visually-hidden heading. */
  headingRef?: Ref<HTMLHeadingElement>;
}

export function FplH2hCard({
  outgoing,
  candidate,
  budget,
  onNext,
  position,
  headingRef,
}: FplH2hCardProps) {
  const { rows, ahead, counted, price } = headToHead(outgoing, candidate);
  const compareHref = compareHrefFor(outgoing, candidate);

  // The bars wait their turn when the card opens, and never again: from the
  // first change of player on, they answer the press at once.
  const pair = `${outgoing.fpl_element_id}|${candidate.fpl_element_id}`;
  const [openedOn] = useState(pair);
  const [opening, setOpening] = useState(true);
  if (opening && pair !== openedOn) setOpening(false);
  const bar = `${styles.bar} ${opening ? styles.opening : ""}`;

  return (
    <section
      aria-labelledby={`h2h-${candidate.fpl_element_id}`}
      className="flex flex-col gap-3 rounded-[14px] border border-text-primary/[0.08] bg-text-primary/[0.02] p-4"
    >
      <h3
        id={`h2h-${candidate.fpl_element_id}`}
        ref={headingRef}
        tabIndex={-1}
        className="sr-only"
      >
        {outgoing.web_name} against {candidate.web_name}
      </h3>

      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        <Face row={outgoing} align="left" />
        <span
          aria-hidden="true"
          className="text-eyebrow text-text-primary/40"
        >
          vs
        </span>
        <Face row={candidate} align="right" />
      </div>

      <CandidateTags candidate={candidate} budget={budget} />

      <dl className="flex flex-col gap-2.5 border-t border-text-primary/[0.06] pt-3">
        {rows.map(({ metric: m, a, b, ahead: win }, row) => {
          const widths = barWidths(m, a, b);
          return (
            <div key={m.stat.key} className="flex flex-col gap-1">
              <dt className="text-center text-body-small text-text-primary/60">
                {m.label}
              </dt>
              <dd className="grid grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)_3.5rem] items-center gap-1.5">
                <span
                  className={`text-stat-xs ${
                    win === "a"
                      ? "text-text-primary"
                      : "text-text-primary/55"
                  }`}
                >
                  <span className="sr-only">{outgoing.web_name}: </span>
                  {a == null ? "—" : m.stat.format(a)}
                  {win === "a" && <span className="sr-only"> (ahead)</span>}
                </span>
                {/* Bars grow outward from the centre line. Decorative — the
                      numbers either side carry the same fact. */}
                <span
                  aria-hidden="true"
                  className="flex h-1.5 overflow-hidden rounded-l-full bg-text-primary/[0.05]"
                >
                  <span
                    className={`${bar} ${styles.mine} h-full w-full rounded-l-full bg-orange-500 ${win === "a" ? "" : "opacity-60"}`}
                    style={barStyle(100 - widths[0], row)}
                  />
                </span>
                <span
                  aria-hidden="true"
                  className="flex h-1.5 overflow-hidden rounded-r-full bg-text-primary/[0.05]"
                >
                  <span
                    className={`${bar} ${styles.theirs} h-full w-full rounded-r-full ${win === "b" ? "bg-text-primary/55" : "bg-text-primary/25"}`}
                    style={barStyle(widths[1] - 100, row)}
                  />
                </span>
                <span
                  className={`text-right text-stat-xs ${
                    win === "b"
                      ? "text-text-primary"
                      : "text-text-primary/55"
                  }`}
                >
                  <span className="sr-only">{candidate.web_name}: </span>
                  {b == null ? "—" : m.stat.format(b)}
                  {win === "b" && <span className="sr-only"> (ahead)</span>}
                </span>
              </dd>
            </div>
          );
        })}
      </dl>

      <p className="border-t border-text-primary/[0.06] pt-3 text-center text-body-medium text-text-primary/80">
        <span className="text-label-medium text-text-primary">
          {candidate.web_name}
        </span>{" "}
        is ahead on{" "}
        <span className="text-stat-small">
          {ahead} of {counted}
        </span>{" "}
        · {price}
      </p>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          {compareHref ? (
            <Link
              href={compareHref}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-orange-200 bg-orange-50 px-3 py-2.5 text-label-medium text-orange-500 transition-colors duration-150 hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none dark:border-orange-500/30 dark:bg-orange-500/[0.08] dark:hover:bg-orange-500/[0.14]"
            >
              See full comparison
            </Link>
          ) : (
            <span
              aria-disabled="true"
              title="We don't hold a full profile for one of these two players, so there is no full comparison."
              className="flex min-h-11 cursor-not-allowed items-center justify-center rounded-[10px] border border-text-primary/[0.08] px-3 py-2.5 text-label-medium text-text-primary/40"
            >
              No full comparison
            </span>
          )}
          <button
            type="button"
            onClick={onNext}
            disabled={!onNext}
            aria-label={
              position
                ? `Next candidate (${position.index} of ${position.total})`
                : "Next candidate"
            }
            className="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-[10px] border border-text-primary/10 bg-text-primary/[0.03] px-3 py-2.5 text-label-medium text-text-primary/80 transition-colors duration-150 hover:bg-text-primary/[0.08] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
          >
            Next candidate
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          {position ? (
            <span className="text-stat-xs text-text-primary/50">
              {position.index} of {position.total}
            </span>
          ) : (
            <span />
          )}
          <a
            href={FPL_TRANSFERS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-label-small text-text-primary/60 underline lg:min-h-0 decoration-text-primary/25 underline-offset-2 transition-colors duration-150 hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
          >
            Transfer in FPL
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
            <span className="sr-only">(opens the FPL site in a new tab)</span>
          </a>
        </div>
      </div>
    </section>
  );
}
