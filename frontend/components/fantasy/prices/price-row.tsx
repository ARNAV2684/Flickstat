import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUp, Lock, Star } from "lucide-react";
import { FplPlayerPhoto } from "@/components/fantasy/fpl-player-photo";
import { cn } from "@/lib/utils";
import {
  isPriceLocked,
  priceForecast,
  type FplForecast,
  type FplPriceRow,
} from "@/lib/utils/fpl-prices";

/** Shared by the header and every row, so the columns cannot drift. */
export const PRICE_GRID =
  "lg:grid-cols-[44px_minmax(0,1.2fr)_72px_minmax(0,2fr)_188px_64px] lg:gap-x-4";

/* The -700 end in light mode, as in the manager bar: the result tokens sit
   under 3:1 on near-white at this size. */
const RISE = "text-emerald-700 dark:text-result-win";
const FALL = "text-red-700 dark:text-result-loss";

/** FPL's status letters. `a` is available and gets no tag. */
const STATUS: Record<string, { short: string; title: string }> = {
  d: { short: "Doubt", title: "Doubtful" },
  i: { short: "Inj", title: "Injured" },
  s: { short: "Susp", title: "Suspended" },
  n: { short: "N/A", title: "Not available" },
  u: { short: "Out", title: "Unavailable" },
};

/** Direction is an arrow and a word as well as a colour. */
export function ForecastPill({ forecast }: { forecast: FplForecast }) {
  const rise = forecast.direction === "rise";
  const Icon = rise ? ArrowUp : ArrowDown;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-label-small",
        rise ? RISE : FALL,
        rise ? "border-result-win/40" : "border-result-loss/40",
        // "Set to" is filled, "Very likely" is only outlined.
        forecast.certain && (rise ? "bg-result-win/12" : "bg-result-loss/12"),
      )}
    >
      <Icon aria-hidden="true" className="size-3" strokeWidth={2.75} />
      {forecast.label}
    </span>
  );
}

/** "+75.9%", "−98.2%". A true minus, so the sign is as wide as the plus. */
function signedPercent(v: number): string {
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${sign}${Math.abs(v).toFixed(1)}%`;
}

export function PriceRow({
  row,
  cutoff,
  watched,
  onToggleWatch,
  signInHref,
  readOnly = false,
}: {
  row: FplPriceRow;
  /** The next update, in epoch ms. */
  cutoff: number;
  watched: boolean;
  /** Null when signed out: the star is then a link to sign in. */
  onToggleWatch: ((code: number, watched: boolean) => void) | null;
  signInHref: string;
  /** No star: the viz API's board is a picture, with nobody to track for. */
  readOnly?: boolean;
}) {
  const forecast = priceForecast(row, cutoff);
  const locked = isPriceLocked(row, cutoff);
  const status = STATUS[row.status];
  const percent = row.percent ?? 0;

  const starClass =
    "relative z-10 flex size-11 cursor-pointer items-center justify-center rounded-lg text-text-primary/45 transition-colors hover:text-orange-500 focus-visible:outline-2 focus-visible:outline-orange-500";

  return (
    <li
      className={cn(
        "relative grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 border-t border-text-primary/[0.06] py-3 pr-4 pl-1 transition-colors lg:py-2",
        PRICE_GRID,
        row.slug && "hover:bg-text-primary/[0.025]",
      )}
    >
      {readOnly ? (
        <span aria-hidden="true" />
      ) : onToggleWatch ? (
        <button
          type="button"
          aria-pressed={watched}
          aria-label={`Track ${row.webName}`}
          onClick={() => onToggleWatch(row.code, !watched)}
          className={starClass}
        >
          <Star
            aria-hidden="true"
            className={cn("size-[18px]", watched && "fill-orange-500 text-orange-500")}
          />
        </button>
      ) : (
        <Link
          href={signInHref}
          prefetch={false}
          aria-label={`Sign in to track ${row.webName}`}
          className={starClass}
        >
          <Star aria-hidden="true" className="size-[18px]" />
        </Link>
      )}

      <div className="flex min-w-0 items-center gap-3">
        <span className="relative flex size-10 shrink-0 items-end justify-center overflow-hidden rounded-full bg-text-primary/[0.05]">
          <FplPlayerPhoto
            fplCode={row.code}
            ourPhotoUrl={row.photoUrl}
            positionShort={row.position}
            sizes="40px"
          />
        </span>
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-1.5">
            {row.slug ? (
              // The ::after stretches the link over the row; the star sits
              // above it on z-10.
              <Link
                href={`/player/${row.slug}`}
                prefetch={false}
                className="truncate text-label-medium text-text-primary/90 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-orange-500"
              >
                {row.webName}
              </Link>
            ) : (
              <span className="truncate text-label-medium text-text-primary/90">
                {row.webName}
              </span>
            )}
            {status && (
              <span
                title={status.title}
                className={cn(
                  "shrink-0 rounded-full border border-result-loss/30 px-1.5 text-body-small",
                  FALL,
                )}
              >
                {status.short}
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-body-small text-text-primary/60">
            {row.badgeUrl && (
              <Image src={row.badgeUrl} alt="" width={14} height={14} className="size-3.5 object-contain" />
            )}
            <span title={row.club}>{row.clubShort}</span>
            <span aria-hidden="true">·</span>
            <span>{row.position}</span>
          </span>
        </span>
      </div>

      <span className="text-right text-stat-small text-text-primary/90 lg:text-left">
        <span className="sr-only">Price </span>£{row.price.toFixed(1)}m
      </span>

      <div className="col-span-2 col-start-2 flex items-center gap-3 lg:col-span-1 lg:col-start-auto">
        <span
          aria-hidden="true"
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-text-primary/[0.08]"
        >
          <span
            className={cn(
              "block h-full rounded-full",
              percent > 0 ? "bg-result-win" : "bg-result-loss",
            )}
            style={{ width: `${Math.min(Math.abs(percent), 100)}%` }}
          />
        </span>
        <span className="w-16 shrink-0 text-right text-stat-xs text-text-primary/80">
          <span className="sr-only">Progress to change </span>
          {row.percent === null ? "–" : signedPercent(row.percent)}
        </span>
      </div>

      {/* On a phone the forecast and ownership share the third line, which
          disappears into one short line when there is no forecast. */}
      <span className="col-start-2 flex items-center gap-1.5 text-body-small text-text-primary/50 lg:col-start-auto">
        <span className="sr-only">Forecast: </span>
        {forecast ? (
          <ForecastPill forecast={forecast} />
        ) : (
          <>
            {locked && (
              <span title="FPL has locked this price for now">
                <Lock aria-hidden="true" className="size-3.5" />
                <span className="sr-only">price locked, </span>
              </span>
            )}
            <span aria-hidden="true">–</span>
            <span className="sr-only">none for the next update</span>
          </>
        )}
      </span>

      <span className="text-right text-stat-xs text-text-primary/60">
        {row.ownership === null ? "–" : `${row.ownership.toFixed(1)}%`}
        <span className="lg:sr-only"> owned</span>
      </span>
    </li>
  );
}
