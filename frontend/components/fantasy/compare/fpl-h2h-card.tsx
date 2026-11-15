"use client";

import { ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { Ref } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { formatNetTransfers, netTransfers } from "@/lib/utils/fpl-suggest";
import { meanDifficulty } from "@/lib/utils/fpl-stats";
import { FplPlayerPhoto } from "../fpl-player-photo";
import { fplFlag } from "../fpl-squad-signals";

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
 * Shared by the rail now and the workspace and the mobile compare layer later
 * (Phases 4–5), so it knows nothing about where it is drawn: two rows in, a
 * budget, and two optional actions out.
 */

/** Where FPL's own transfer screen lives. Outbound, plain, never an edit. */
const FPL_TRANSFERS_URL = "https://fantasy.premierleague.com/transfers";

interface Metric {
  key: string;
  label: string;
  /** Null = no number for this side; the row is shown as "—" and not counted. */
  value: (row: FplCandidate) => number | null;
  format: (value: number) => string;
  lowerIsBetter?: boolean;
  /** Bar length for a value — defaults to the value itself. */
  magnitude?: (value: number) => number;
}

function num(value: number | string | null | undefined): number | null {
  if (value == null) return null;
  const n = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

const METRICS: Metric[] = [
  {
    key: "total",
    label: "Total points",
    value: (r) => r.total_points,
    format: (v) => String(v),
  },
  {
    key: "form",
    label: "Form",
    value: (r) => num(r.form),
    format: (v) => v.toFixed(1),
  },
  {
    key: "ppg",
    label: "Points per game",
    value: (r) => num(r.points_per_game),
    format: (v) => v.toFixed(1),
  },
  {
    key: "bonus",
    label: "Bonus",
    value: (r) => r.bonus,
    format: (v) => String(v),
  },
  {
    key: "net",
    label: "Net transfers, this GW",
    value: (r) =>
      r.transfers_in_event == null && r.transfers_out_event == null
        ? null
        : netTransfers(r),
    format: formatNetTransfers,
  },
  {
    key: "fdr",
    // Candidate rows carry the five gameweeks after the viewed one
    // (`FIXTURE_RUN_LENGTH` in fpl-team.ts) — the table's "Next 5" run.
    label: "Fixtures, next 5 · avg difficulty",
    value: (r) => meanDifficulty(r.fixtures),
    format: (v) => v.toFixed(1),
    lowerIsBetter: true,
    // 1 is the kindest fixture, so ease (6 − d) is what the bar measures.
    magnitude: (v) => 6 - v,
  },
];

type Side = "left" | "right" | null;

function winner(m: Metric, a: number | null, b: number | null): Side {
  if (a == null || b == null || a === b) return null;
  const leftBetter = m.lowerIsBetter ? a < b : a > b;
  return leftBetter ? "left" : "right";
}

/** Each side's bar as a share of the longer one, 0–100. */
function barWidths(
  m: Metric,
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
        <span className="block truncate text-[14px] font-bold leading-tight text-text-primary">
          {row.web_name}
        </span>
        <span className="block truncate font-mono text-[12px] tabular-nums text-text-primary/60">
          {row.club_short} · {money(row.price)}
        </span>
      </span>
    </div>
  );
}

/** "In budget" / "Needs +£0.3m" / the availability flag — his one tag. */
function CandidateTags({
  candidate,
  budget,
}: {
  candidate: FplCandidate;
  budget: number;
}) {
  const flag = fplFlag(candidate);
  // Tenths, so 5.6 + 0.3 is 5.9 and not 5.8999999.
  const over =
    (Math.round(candidate.price * 10) - Math.round(budget * 10)) / 10;
  return (
    <div className="flex flex-wrap justify-end gap-1.5">
      {over <= 0 ? (
        <span className="rounded-full bg-result-win/10 px-2 py-0.5 font-mono text-[12px] font-bold text-emerald-700 dark:text-result-win">
          In budget
        </span>
      ) : (
        <span className="rounded-full bg-text-primary/[0.06] px-2 py-0.5 font-mono text-[12px] font-bold tabular-nums text-text-primary/75">
          Needs +{money(over)}
        </span>
      )}
      {candidate.isClubBlocked && (
        <span className="rounded-full bg-result-loss/15 px-2 py-0.5 font-mono text-[12px] font-bold text-red-700 dark:text-result-loss">
          Would be 4th {candidate.club_short}
        </span>
      )}
      {flag && (
        <span
          title={candidate.news ?? flag.label}
          className={`rounded-full px-2 py-0.5 font-mono text-[12px] font-bold text-greys-950 ${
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
  const rows = METRICS.map((m) => {
    const a = m.value(outgoing);
    const b = m.value(candidate);
    return { m, a, b, win: winner(m, a, b), widths: barWidths(m, a, b) };
  });
  const counted = rows.filter((r) => r.a != null && r.b != null).length;
  const ahead = rows.filter((r) => r.win === "right").length;
  const diff =
    (Math.round(candidate.price * 10) - Math.round(outgoing.price * 10)) / 10;
  const priceText =
    diff === 0
      ? "same price"
      : diff > 0
        ? `costs ${money(diff)} more`
        : `saves ${money(-diff)}`;

  const compareHref =
    outgoing.slug && candidate.slug
      ? `/compare/${outgoing.slug}/${candidate.slug}`
      : null;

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
          className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/40"
        >
          vs
        </span>
        <Face row={candidate} align="right" />
      </div>

      <CandidateTags candidate={candidate} budget={budget} />

      <dl className="flex flex-col gap-2.5 border-t border-text-primary/[0.06] pt-3">
        {rows.map(({ m, a, b, win, widths }) => (
          <div key={m.key} className="flex flex-col gap-1">
            <dt className="text-center text-[12px] text-text-primary/60">
              {m.label}
            </dt>
            <dd className="grid grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)_3.5rem] items-center gap-1.5">
              <span
                className={`font-mono text-[13px] tabular-nums ${
                  win === "left"
                    ? "font-bold text-text-primary"
                    : "text-text-primary/55"
                }`}
              >
                <span className="sr-only">{outgoing.web_name}: </span>
                {a == null ? "—" : m.format(a)}
                {win === "left" && <span className="sr-only"> (ahead)</span>}
              </span>
              {/* Bars grow outward from the centre line. Decorative — the
                    numbers either side carry the same fact. */}
              <span
                aria-hidden="true"
                className="flex h-1.5 justify-end overflow-hidden rounded-l-full bg-text-primary/[0.05]"
              >
                <span
                  className={`h-full rounded-l-full bg-orange-500 ${win === "left" ? "" : "opacity-60"}`}
                  style={{ width: `${widths[0]}%` }}
                />
              </span>
              <span
                aria-hidden="true"
                className="flex h-1.5 overflow-hidden rounded-r-full bg-text-primary/[0.05]"
              >
                <span
                  className={`h-full rounded-r-full ${win === "right" ? "bg-text-primary/55" : "bg-text-primary/25"}`}
                  style={{ width: `${widths[1]}%` }}
                />
              </span>
              <span
                className={`text-right font-mono text-[13px] tabular-nums ${
                  win === "right"
                    ? "font-bold text-text-primary"
                    : "text-text-primary/55"
                }`}
              >
                <span className="sr-only">{candidate.web_name}: </span>
                {b == null ? "—" : m.format(b)}
                {win === "right" && <span className="sr-only"> (ahead)</span>}
              </span>
            </dd>
          </div>
        ))}
      </dl>

      <p className="border-t border-text-primary/[0.06] pt-3 text-center text-[13px] text-text-primary/80">
        <span className="font-semibold text-text-primary">
          {candidate.web_name}
        </span>{" "}
        is ahead on{" "}
        <span className="font-mono font-bold tabular-nums">
          {ahead} of {counted}
        </span>{" "}
        · {priceText}
      </p>

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          {compareHref ? (
            <Link
              href={compareHref}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-[10px] border border-orange-200 bg-orange-50 px-3 py-2.5 text-[13px] font-semibold text-orange-500 transition-colors duration-150 hover:bg-orange-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none dark:border-orange-500/30 dark:bg-orange-500/[0.08] dark:hover:bg-orange-500/[0.14]"
            >
              See full comparison
            </Link>
          ) : (
            <span
              aria-disabled="true"
              title="We don't hold a full profile for one of these two players, so there is no full comparison."
              className="flex min-h-11 cursor-not-allowed items-center justify-center rounded-[10px] border border-text-primary/[0.08] px-3 py-2.5 text-[13px] font-semibold text-text-primary/40"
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
            className="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-[10px] border border-text-primary/10 bg-text-primary/[0.03] px-3 py-2.5 text-[13px] font-semibold text-text-primary/80 transition-colors duration-150 hover:bg-text-primary/[0.08] hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
          >
            Next candidate
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          {position ? (
            <span className="font-mono text-[12px] tabular-nums text-text-primary/50">
              {position.index} of {position.total}
            </span>
          ) : (
            <span />
          )}
          <a
            href={FPL_TRANSFERS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-[12px] font-semibold text-text-primary/60 underline lg:min-h-0 decoration-text-primary/25 underline-offset-2 transition-colors duration-150 hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 motion-reduce:transition-none"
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
