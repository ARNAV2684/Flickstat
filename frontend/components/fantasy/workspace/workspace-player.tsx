"use client";

import { ArrowUpRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { FplCandidate } from "@/lib/queries/fpl-team";
import { CandidateTags } from "../compare/fpl-h2h-card";
import {
  compareHref,
  FPL_TRANSFERS_URL,
  headToHead,
} from "../compare/head-to-head";
import { FplStatColumns } from "../compare/stat-columns";
import { FplFace } from "../fpl-face";
import { FplFixturePill } from "../fpl-fixture-pill";
import { FplWorkspaceBand, type SquadLine } from "./workspace-band";

/**
 * The replacements workspace's right side: the candidate in your line, and
 * every number of his against your player's.
 *
 * IT STAYS ON SCREEN WHILE THE LIST SCROLLS, and it is the page that scrolls:
 * nothing in here has a scrollbar. It sticks under the site header, or higher
 * on a screen too short for all of it, so its last row is always reachable.
 * That needs its own height, which is measured into `--fpl-player-h`; until
 * then the `var()` falls back to nothing and it sticks under the header.
 *
 * NEVER EMPTY ONCE THE LIST HAS LOADED: with nobody chosen it shows the first
 * player in the list.
 */
export function FplWorkspacePlayer({
  lines,
  outgoing,
  candidate,
  budget,
  loading,
  onNext,
}: {
  lines: SquadLine[];
  /** Your player's numbers. Null while they load, or when we have none. */
  outgoing: FplCandidate | null;
  candidate: FplCandidate | null;
  budget: number;
  loading: boolean;
  /** The next row of the list. Omitted when there is no other one. */
  onNext?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () =>
      el.style.setProperty("--fpl-player-h", `${el.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className="min-w-0 lg:sticky lg:top-[min(var(--spacing-header-desktop)+1rem,100dvh-var(--fpl-player-h,0px)-1rem)]"
    >
      <FplWorkspaceBand lines={lines} candidate={candidate} />
      <div className="@container rounded-b-[14px] border border-t-0 border-text-primary/[0.09] bg-text-primary/[0.02] px-[18px] py-3.5">
        {outgoing && candidate ? (
          <Comparison
            outgoing={outgoing}
            candidate={candidate}
            budget={budget}
            onNext={onNext}
          />
        ) : loading ? (
          <ComparisonSkeleton />
        ) : (
          <p className="py-10 text-center text-body-medium text-text-primary/65">
            Nobody to compare yet. Choose a player from the list to see him
            here.
          </p>
        )}
      </div>
    </div>
  );
}

const BUTTON =
  "inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border px-3.5 text-label-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500 lg:min-h-9 motion-reduce:transition-none";
const BUTTON_QUIET =
  "border-text-primary/[0.14] text-text-primary/85 hover:bg-text-primary/[0.06] hover:text-text-primary";

function Comparison({
  outgoing,
  candidate,
  budget,
  onNext,
}: {
  outgoing: FplCandidate;
  candidate: FplCandidate;
  budget: number;
  onNext?: () => void;
}) {
  const { ahead, counted, price } = headToHead(outgoing, candidate);
  const href = compareHref(outgoing, candidate);

  return (
    <section
      aria-label={`${candidate.web_name} against ${outgoing.web_name}`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-text-primary/[0.09] pb-3">
        <Who row={outgoing} mine />
        {/* Heard on every new choice: the panel changes and focus does not. */}
        <div
          aria-live="polite"
          className="flex min-h-11 max-w-[11.5rem] flex-col items-center justify-center gap-0.5 text-center"
        >
          <p className="text-balance text-label-medium text-text-primary">
            {candidate.web_name} is ahead on {ahead} of {counted}
          </p>
          <p className="text-body-small text-text-primary/70">{price}</p>
          <CandidateTags
            candidate={candidate}
            budget={budget}
            exceptionsOnly
            className="justify-center pt-0.5"
          />
        </div>
        <Who row={candidate} />
      </div>

      <FplStatColumns outgoing={outgoing} candidate={candidate} />

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t border-text-primary/[0.09] pt-3">
        <p className="text-body-small text-text-primary/65">
          Nothing changes on FPL. This is only a preview.
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={FPL_TRANSFERS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${BUTTON} ${BUTTON_QUIET}`}
          >
            Transfer in FPL
            <ArrowUpRight aria-hidden="true" className="size-4" />
            <span className="sr-only">(opens the FPL site in a new tab)</span>
          </a>
          {href ? (
            <Link
              href={href}
              className={`${BUTTON} border-orange-500/40 bg-orange-500/[0.08] text-orange-700 hover:bg-orange-500/[0.14] dark:text-orange-400`}
            >
              See full comparison
            </Link>
          ) : (
            <span
              aria-disabled="true"
              title="We don't hold a full profile for one of these two players, so there is no full comparison."
              className={`${BUTTON} cursor-not-allowed border-text-primary/[0.08] text-text-primary/50`}
            >
              No full comparison
            </span>
          )}
          <button
            type="button"
            onClick={onNext}
            disabled={!onNext}
            className={`${BUTTON} ${BUTTON_QUIET} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50`}
          >
            Next player
            <ChevronRight aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </section>
  );
}

/**
 * Face, name, and his next five under it (three when the panel is under 600px:
 * five would be squashed until the codes ran together). The club and price sit beside the
 * name, and drop below it when the name is long or the panel narrow, so
 * neither is ever cut short.
 */
function Who({ row, mine = false }: { row: FplCandidate; mine?: boolean }) {
  return (
    <div
      className={`flex min-w-0 items-center gap-2.5 ${mine ? "" : "flex-row-reverse"}`}
    >
      <FplFace
        fplCode={row.fpl_code}
        photoUrl={row.photo_url}
        positionShort={row.position_short}
        teamColour={row.team_colour}
        sizes="64px"
        ring={mine ? "ring-2 ring-orange-500" : undefined}
      />
      <div className="min-w-0 flex-1">
        <p
          className={`flex flex-wrap items-baseline gap-x-1.5 ${mine ? "" : "justify-end"}`}
        >
          <span className="max-w-full truncate text-label-medium text-text-primary">
            {row.web_name}
          </span>
          <span className="whitespace-nowrap text-body-small text-text-primary/65">
            {row.club_short} · £{row.price.toFixed(1)}m
          </span>
        </p>
        <div
          className={`mt-1 max-w-[10.25rem] @max-[599px]:max-w-24 ${mine ? "" : "ml-auto"}`}
        >
          <FplFixturePill fixtures={row.fixtures} fit="row" />
        </div>
      </div>
    </div>
  );
}

function ComparisonSkeleton(): ReactNode {
  return (
    <div
      aria-busy="true"
      aria-label="Loading the comparison"
      className="flex animate-pulse flex-col gap-4 motion-reduce:animate-none"
    >
      <div className="flex justify-between border-b border-text-primary/[0.09] pb-3">
        <div className="h-11 w-48 rounded-[10px] bg-text-primary/[0.06]" />
        <div className="h-11 w-48 rounded-[10px] bg-text-primary/[0.06]" />
      </div>
      <div className="h-[23rem] rounded-[10px] bg-text-primary/[0.03]" />
    </div>
  );
}
