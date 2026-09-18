import type { FplComparePlayer } from "@/lib/queries/fpl-compare";
import { perNinety } from "@/lib/utils/fpl-stats";
import {
  CompareFplBlockHeading,
  CompareFplRow,
  DASH,
  fmt,
  higher,
  lower,
  ordinal,
  type CompareFplRowData,
} from "./compare-fpl-row";

/**
 * Blocks D, E and F — the FPL-only reference rows, behind one toggle.
 *
 * ONLY WHAT THE STAT TABLE CANNOT SHOW. Goals, assists, xA, clean sheets,
 * goals conceded, saves, penalties saved, cards and minutes are already on
 * `CompareStatTable` further down this page; repeating them here would put the
 * same number in two places, and the first time they disagree (they come from
 * different providers) the page contradicts itself. What stays is the half
 * that only FPL has: its own bonus system, its defensive-contribution count,
 * ICT, price and transfer momentum, and the set-piece and availability data.
 *
 * COLLAPSED BY DEFAULT. Blocks A, B and C are the argument; these are
 * reference. A reader who wants them opens them.
 *
 * NO THRESHOLD COPY FOR DEFENSIVE CONTRIBUTION. FPL has moved the thresholds
 * since the category was introduced, so this shows the count and the rate and
 * never "needs 10 for the points" — the same rule the dossier follows.
 */

/** FPL's status codes. Copied from the dossier's signals, not imported, for
 *  the reason that file gives: nothing live should depend on a dormant file. */
const STATUS_LABEL: Record<string, string> = {
  a: "Available",
  d: "Doubtful",
  i: "Injured",
  s: "Suspended",
  u: "Unavailable",
  n: "Not in squad",
};

function signedPrice(value: number | null | undefined): string {
  if (value == null || value === 0) return DASH;
  return `${value > 0 ? "+" : "−"}£${Math.abs(value).toFixed(1)}m`;
}

function signedCount(value: number | null): string {
  if (value == null || value === 0) return DASH;
  const abs = Math.abs(value);
  const text = abs >= 1000 ? `${(abs / 1000).toFixed(1)}k` : String(abs);
  return `${value > 0 ? "+" : "−"}${text}`;
}

function netTransfers(p: FplComparePlayer): number | null {
  const tin = p.row.transfers_in_event;
  const tout = p.row.transfers_out_event;
  if (tin == null || tout == null) return null;
  return tin - tout;
}

function availability(p: FplComparePlayer): string {
  const word = STATUS_LABEL[p.row.status] ?? p.row.status;
  if (p.row.status === "a" || p.row.chance_next == null) return word;
  return `${word} · ${p.row.chance_next}%`;
}

function newsLine(p: FplComparePlayer): string | null {
  const news = p.row.news?.trim();
  if (!news) return null;
  return news.length > 48 ? `${news.slice(0, 47)}…` : news;
}

function takerOrder(order: number | null | undefined): string {
  return order == null ? DASH : ordinal(order) ?? DASH;
}

function Group({
  title,
  rows,
  cA,
  cB,
  names,
}: {
  title: string;
  rows: CompareFplRowData[];
  cA: string;
  cB: string;
  names: readonly [string, string];
}) {
  return (
    <>
      <CompareFplBlockHeading title={title} />
      <div className="divide-y divide-white/[0.03]">
        {rows.map((row) => (
          <CompareFplRow key={row.label} row={row} cA={cA} cB={cB} names={names} />
        ))}
      </div>
    </>
  );
}

export function CompareFplDetail({
  a,
  b,
  cA,
  cB,
}: {
  a: FplComparePlayer;
  b: FplComparePlayer;
  cA: string;
  cB: string;
}) {
  const ra = a.row;
  const rb = b.row;
  const names = [ra.web_name, rb.web_name] as const;

  const dcA = perNinety(ra.defensive_contribution, ra.minutes);
  const dcB = perNinety(rb.defensive_contribution, rb.minutes);
  const bpsA = perNinety(ra.bps, ra.minutes);
  const bpsB = perNinety(rb.bps, rb.minutes);

  // Block D — FPL's own scoring system, the half the stat table cannot see.
  const scoring: CompareFplRowData[] = [
    {
      label: "Bonus points",
      aDisplay: String(ra.bonus ?? DASH),
      bDisplay: String(rb.bonus ?? DASH),
      winner: higher(ra.bonus, rb.bonus),
    },
    {
      label: "BPS",
      aDisplay: String(ra.bps ?? DASH),
      bDisplay: String(rb.bps ?? DASH),
      winner: higher(ra.bps, rb.bps),
      aSub: bpsA == null ? null : `${fmt(bpsA)} per 90`,
      bSub: bpsB == null ? null : `${fmt(bpsB)} per 90`,
    },
    {
      // Frequently the whole case for a cheap DEF or MID. Count and rate only:
      // see the docblock on why there is no threshold here.
      label: "Def. contribution",
      aDisplay: String(ra.defensive_contribution ?? DASH),
      bDisplay: String(rb.defensive_contribution ?? DASH),
      winner: higher(ra.defensive_contribution, rb.defensive_contribution),
      aSub: dcA == null ? null : `${fmt(dcA)} per 90`,
      bSub: dcB == null ? null : `${fmt(dcB)} per 90`,
    },
    {
      label: "ICT index",
      aDisplay: fmt(ra.ict_index),
      bDisplay: fmt(rb.ict_index),
      winner: higher(ra.ict_index, rb.ict_index),
      aSub: `T ${fmt(ra.threat, 0)} · C ${fmt(ra.creativity, 0)}`,
      bSub: `T ${fmt(rb.threat, 0)} · C ${fmt(rb.creativity, 0)}`,
    },
  ];

  // Block E — price and ownership momentum. ALL NEUTRAL: a rising price and a
  // wave of transfers in are demand, not quality, and whether to follow the
  // crowd or beat it is exactly the reader's decision.
  const market: CompareFplRowData[] = [
    {
      label: "Price this GW",
      aDisplay: signedPrice(ra.cost_change_event),
      bDisplay: signedPrice(rb.cost_change_event),
      winner: null,
    },
    {
      label: "Price since start",
      aDisplay: signedPrice(ra.cost_change_start),
      bDisplay: signedPrice(rb.cost_change_start),
      winner: null,
    },
    {
      label: "Net transfers",
      aDisplay: signedCount(netTransfers(a)),
      bDisplay: signedCount(netTransfers(b)),
      winner: null,
      aSub: "this gameweek",
      bSub: "this gameweek",
    },
  ];

  // Block F — risk and duty. At equal price, set-piece duty is often the
  // entire answer, so first taker beats second, and any taker beats none.
  const duty: CompareFplRowData[] = [
    {
      label: "Availability",
      aDisplay: availability(a),
      bDisplay: availability(b),
      winner: null,
      aSub: newsLine(a),
      bSub: newsLine(b),
    },
    {
      label: "Penalties",
      aDisplay: takerOrder(ra.penalties_order),
      bDisplay: takerOrder(rb.penalties_order),
      winner: lower(ra.penalties_order ?? null, rb.penalties_order ?? null),
    },
    {
      label: "Free kicks",
      aDisplay: takerOrder(ra.freekicks_order),
      bDisplay: takerOrder(rb.freekicks_order),
      winner: lower(ra.freekicks_order ?? null, rb.freekicks_order ?? null),
    },
    {
      label: "Corners",
      aDisplay: takerOrder(ra.corners_order),
      bDisplay: takerOrder(rb.corners_order),
      winner: lower(ra.corners_order ?? null, rb.corners_order ?? null),
    },
  ];

  return (
    <details className="group border-t border-white/[0.04]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 py-3 font-mono text-[11px] font-semibold uppercase tracking-widest text-text-primary/55 hover:text-text-primary/75 sm:px-4 [&::-webkit-details-marker]:hidden">
        <span>More FPL detail</span>
        <span
          aria-hidden
          className="text-[12px] transition-transform group-open:rotate-180 motion-reduce:transition-none"
        >
          ▾
        </span>
      </summary>

      <Group title="FPL scoring" rows={scoring} cA={cA} cB={cB} names={names} />
      <Group title="Price & transfers" rows={market} cA={cA} cB={cB} names={names} />
      <Group title="Risk & duty" rows={duty} cA={cA} cB={cB} names={names} />
    </details>
  );
}
