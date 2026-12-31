"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, Timer, Users } from "lucide-react";
import { useFplDeadline } from "@/components/fantasy/fpl-deadline";
import {
  isPriceUpdatePending,
  priceForecast,
  type FplPriceRow,
} from "@/lib/utils/fpl-prices";
import { ForecastPill } from "./price-row";

const pad = (n: number) => String(n).padStart(2, "0");

const CTA =
  "inline-flex min-h-11 items-center rounded-lg bg-text-primary px-4 text-label-medium text-bg-primary transition hover:bg-text-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500";

/** Shown wherever a squad is needed and there is no linked team to read. */
export function LinkTeamCta() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <p className="text-body-medium text-text-primary/70">
        See which of your players are about to rise or fall.
      </p>
      {/* `from` brings them back here once the team is saved. Signed-out
          visitors go through login on the way (proxy.ts keeps the query). */}
      <Link href="/fantasy/connect?from=price-changes" className={CTA}>
        Link your team
      </Link>
    </div>
  );
}

/** "00:00" in the given zone; the reader's own when omitted. */
function clock(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** "Fri 17:20" in the reader's zone. The day matters when FPL is down and this
 *  is last night's copy. */
function dayAndTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function PriceSummary({
  deadline,
  deadlines,
  updatedAt,
  now,
  cutoff,
  rows,
  squad,
}: {
  deadline: string | null;
  deadlines: string[];
  updatedAt: string | null;
  /** The server's clock at render, for the first paint. */
  now: number;
  cutoff: number;
  rows: FplPriceRow[];
  /** What to show under the countdown. */
  squad:
    | { state: "unlinked" }
    | { state: "unavailable"; message: string }
    | { state: "ok"; rows: FplPriceRow[] }
    /** No squad block at all: the viz API's read-only board. */
    | { state: "none" };
}) {
  // Null until mounted, which is also what keeps the reader's own time zone
  // out of the server render.
  const view = useFplDeadline(deadline ?? "");
  const t = view?.t ?? null;
  const passed = view !== null && t === null;

  const setToMove = rows.filter((r) => priceForecast(r, cutoff)?.certain).length;
  const risen = rows.filter((r) => r.costChangeEvent > 0).length;
  const fallen = rows.filter((r) => r.costChangeEvent < 0).length;

  const ukTime = deadline ? clock(deadline, "Europe/London") : null;
  const ownTime = deadline && view ? clock(deadline) : null;

  const pill =
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-label-small";

  return (
    <section
      aria-label="Next price change"
      className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015]"
    >
      <div className="flex flex-col gap-4 px-4 py-4 md:flex-row md:items-end md:justify-between md:px-6">
        <div>
          <p className="flex flex-wrap items-center gap-x-1.5 text-body-small text-text-primary/60">
            <Timer aria-hidden="true" className="size-3.5" />
            <span className="text-label-small text-text-primary/80">
              Next price change
            </span>
            {ukTime && <span>· {ukTime} UK</span>}
            {ownTime && ownTime !== ukTime && <span>· {ownTime} your time</span>}
          </p>
          {deadline === null ? (
            <p className="mt-2 text-body-medium text-text-primary/70">
              FPL hasn&apos;t published the next update time.
            </p>
          ) : passed ? (
            <p className="mt-2 text-body-medium text-text-primary/70">
              Prices are changing now. Refresh in a few minutes.
            </p>
          ) : (
            <p className="mt-1.5 text-stat-large text-text-primary/90" role="timer">
              {t ? pad(t.days * 24 + t.hours) : "--"}
              <span className="ml-1 text-body-small text-text-primary/60">h </span>
              {t ? pad(t.mins) : "--"}
              <span className="ml-1 text-body-small text-text-primary/60">m </span>
              {t ? pad(t.secs) : "--"}
              <span className="ml-1 text-body-small text-text-primary/60">s</span>
            </p>
          )}
          {/* Height reserved: the time fills in after mount. */}
          <p className="mt-1 min-h-[18px] text-body-small text-text-primary/55">
            {view && updatedAt && `Forecast updated ${dayAndTime(updatedAt)}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className={`${pill} border-text-primary/[0.1] text-text-primary/80`}>
            {setToMove} set to move
          </span>
          <span
            className={`${pill} border-result-win/40 text-emerald-700 dark:text-result-win`}
          >
            <ArrowUp aria-hidden="true" className="size-3" strokeWidth={2.75} />
            {risen} risen this GW
          </span>
          <span
            className={`${pill} border-result-loss/40 text-red-700 dark:text-result-loss`}
          >
            <ArrowDown aria-hidden="true" className="size-3" strokeWidth={2.75} />
            {fallen} fallen this GW
          </span>
        </div>
      </div>

      {isPriceUpdatePending(deadlines, updatedAt, now) && (
        <p className="px-4 pb-4 text-body-small text-text-primary/60 md:px-6">
          FPL is still applying the latest changes, so these forecasts may be
          out of date for a short while.
        </p>
      )}

      {squad.state !== "none" && (
      <div className="border-t border-text-primary/[0.06] px-4 py-4 md:px-6">
        <h2 className="mb-2.5 flex items-center gap-1.5 text-label-small text-text-primary/80">
          <Users aria-hidden="true" className="size-3.5" />
          Your squad
        </h2>
        {squad.state === "unlinked" ? (
          <LinkTeamCta />
        ) : squad.state === "unavailable" ? (
          <p className="text-body-medium text-text-primary/60">{squad.message}</p>
        ) : (
          <SquadMovers rows={squad.rows} cutoff={cutoff} />
        )}
      </div>
      )}
    </section>
  );
}

function SquadMovers({ rows, cutoff }: { rows: FplPriceRow[]; cutoff: number }) {
  const movers = rows.flatMap((row) => {
    const forecast = priceForecast(row, cutoff);
    return forecast ? [{ row, forecast }] : [];
  });

  if (movers.length === 0) {
    return (
      <p className="text-body-medium text-text-primary/60">
        None of your players are close to a price change tonight.
      </p>
    );
  }
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-2.5">
      {movers.map(({ row, forecast }) => (
        <li key={row.code} className="flex items-center gap-2">
          <span className="text-label-medium text-text-primary/90">
            {row.webName}
          </span>
          <ForecastPill forecast={forecast} />
        </li>
      ))}
    </ul>
  );
}
