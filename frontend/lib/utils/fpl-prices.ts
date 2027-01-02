/**
 * Price-change rules for /fantasy/fpl-price-changes. Pure, so the server and
 * the browser share one definition of "set to rise".
 *
 * EVERYTHING HERE IS ABOUT THE NEXT UPDATE ONLY. FPL also forecasts the two
 * after it; the page deliberately never mentions them.
 */

/** One player on the board: FPL's numbers plus our photo, badge and link. */
export interface FplPriceRow {
  code: number;
  /** Null when we have no page for him. */
  slug: string | null;
  webName: string;
  /** Searched, not shown: "Mohamed Salah" behind "M.Salah". */
  fullName: string | null;
  photoUrl: string | null;
  badgeUrl: string | null;
  club: string;
  clubShort: string;
  position: string;
  /** In £m. */
  price: number;
  ownership: number | null;
  status: string;
  costChangeEvent: number;
  /** Signed progress to the next change. Negative is towards a fall. */
  percent: number | null;
  /** FPL's -5..5 rating for the next update. */
  likelihood: number | null;
  lockedUntil: string | null;
}

export interface FplForecast {
  label:
    | "Set to rise"
    | "Set to fall"
    | "Very likely to rise"
    | "Very likely to fall";
  direction: "rise" | "fall";
  /** True for "Set to": FPL projects 100% or more by the deadline. */
  certain: boolean;
}

/** The next update time still ahead of `now`, or null when none is known. */
export function nextPriceDeadline(
  deadlines: string[],
  now: number,
): string | null {
  return (
    deadlines
      .filter((d) => Date.parse(d) > now)
      .sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null
  );
}

/**
 * A deadline has passed and FPL has not recalculated since, so every forecast
 * on screen is about an update that is already happening.
 */
export function isPriceUpdatePending(
  deadlines: string[],
  updatedAt: string | null,
  now: number,
): boolean {
  if (!updatedAt) return false;
  const updated = Date.parse(updatedAt);
  return deadlines.some((d) => {
    const t = Date.parse(d);
    return t <= now && updated < t;
  });
}

/** Whether FPL is holding his price past the update at `cutoff`. */
export function isPriceLocked(row: FplPriceRow, cutoff: number): boolean {
  return row.lockedUntil !== null && Date.parse(row.lockedUntil) > cutoff;
}

/**
 * One of four labels, or null for everyone else.
 *
 * FPL's rating is 5 at a projected 100% or more and 4 from 95%. Anything lower
 * is a player who probably will not move tonight, so he gets no label.
 */
export function priceForecast(
  row: FplPriceRow,
  cutoff: number,
): FplForecast | null {
  const l = row.likelihood ?? 0;
  if (Math.abs(l) < 4 || isPriceLocked(row, cutoff)) return null;
  const certain = Math.abs(l) >= 5;
  return l > 0
    ? {
        label: certain ? "Set to rise" : "Very likely to rise",
        direction: "rise",
        certain,
      }
    : {
        label: certain ? "Set to fall" : "Very likely to fall",
        direction: "fall",
        certain,
      };
}

/** "Set to", then "Very likely", then everyone else; closest first in each. */
export function sortByLikelihood(
  rows: FplPriceRow[],
  cutoff: number,
): FplPriceRow[] {
  const rank = (r: FplPriceRow) => {
    const f = priceForecast(r, cutoff);
    return f === null ? 2 : f.certain ? 0 : 1;
  };
  return [...rows].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      Math.abs(b.percent ?? 0) - Math.abs(a.percent ?? 0) ||
      (b.ownership ?? 0) - (a.ownership ?? 0),
  );
}

export type PriceDirectionFilter = "all" | "rising" | "falling";

/** Rows per "show more" on the price board (and the viz API's `show` steps). */
export const PRICE_BATCH = 30;

export interface PriceFilters {
  direction: PriceDirectionFilter;
  likelyOnly: boolean;
  lockedOnly: boolean;
  /** "" is every position / club. */
  position: string;
  club: string;
  search: string;
}

export const NO_PRICE_FILTERS: PriceFilters = {
  direction: "all",
  likelyOnly: false,
  lockedOnly: false,
  position: "",
  club: "",
  search: "",
};

/** Lowercase and unaccented, so "guehi" finds Guéhi and "odegaard" Ødegaard. */
function fold(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/ł/g, "l")
    .replace(/đ/g, "d")
    .replace(/ı/g, "i")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss");
}

export function filterPriceRows(
  rows: FplPriceRow[],
  f: PriceFilters,
  cutoff: number,
): FplPriceRow[] {
  const q = fold(f.search.trim());
  return rows.filter((r) => {
    if (f.direction === "rising" && !((r.percent ?? 0) > 0)) return false;
    if (f.direction === "falling" && !((r.percent ?? 0) < 0)) return false;
    if (f.position && r.position !== f.position) return false;
    if (f.club && r.clubShort !== f.club) return false;
    if (f.lockedOnly && !isPriceLocked(r, cutoff)) return false;
    if (f.likelyOnly && priceForecast(r, cutoff) === null) return false;
    return !q || fold(`${r.webName} ${r.fullName ?? ""}`).includes(q);
  });
}
