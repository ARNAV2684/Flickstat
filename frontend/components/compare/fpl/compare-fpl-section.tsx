import type { ReactNode } from "react";
import { FplPlayerPhoto } from "@/components/fantasy/fpl-player-photo";
import { Shareable } from "@/components/ui/shareable";
import {
  getFplComparePair,
  type FplComparePlayer,
} from "@/lib/queries/fpl-compare";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { CompareFplClub } from "./compare-fpl-club";
import { CompareFplDetail } from "./compare-fpl-detail";
import { CompareFplFixtures } from "./compare-fpl-fixtures";
import { CompareFplForm } from "./compare-fpl-form";
import {
  CompareFplBlockHeading,
  CompareFplRow,
  DASH,
  fmt,
  higher,
  type CompareFplRowData,
} from "./compare-fpl-row";

/**
 * The FPL head-to-head band, between the radar and the heatmap.
 *
 * The rest of this page answers "which of these two is the better footballer".
 * This band answers "which of these two do I actually own", which is a
 * different question: it is about price, ownership, what the game PAYS for the
 * position each player is registered in, and what each of them is about to
 * play.
 *
 *
 * THE GATE IS THE QUERY'S, NOT THIS COMPONENT'S.
 *
 * `getFplComparePair` returns null unless BOTH players are FPL players, so a
 * La Liga pairing renders nothing at all — no heading, no empty card, no gap.
 * That is why this component returns `null` rather than a "no FPL data" state:
 * on a Barcelona-vs-Madrid page an FPL band would be noise, not information.
 *
 *
 * IT MUST NOT HOLD UP THE RADAR.
 *
 * The page awaits one large `Promise.all` and renders everything after it.
 * This section is deliberately NOT in that array — it is awaited here, inside
 * its own `<Suspense>`, so the radar and the stat table paint on schedule and
 * a pairing that will never show a band costs the page one cached lookup.
 */

interface Props {
  lensIdA: string;
  lensIdB: string;
  /** The same two colours the radar and the stat table already resolved. */
  cA: string;
  cB: string;
  /** Passed straight to `Shareable`, matching the radar and the stat table.
   *  Required unless `preview` is set. */
  shareFilename?: string;
  shareTitle?: string;
  exportContext?: ReactNode;
  /**
   * Render as a static preview (the signed-out /fantasy carousel): no share
   * button, no collapsed detail, and a neutral heading — that page is kept
   * free of the game's brand name, which this band otherwise carries.
   */
  preview?: boolean;
}

function pointsPerMillion(p: FplComparePlayer): number | null {
  const price = p.row.price;
  if (!price) return null;
  return p.row.total_points / price;
}

function headlineRows(
  a: FplComparePlayer,
  b: FplComparePlayer,
): CompareFplRowData[] {
  const ppmA = pointsPerMillion(a);
  const ppmB = pointsPerMillion(b);

  return [
    {
      label: "Total points",
      aDisplay: String(a.row.total_points),
      bDisplay: String(b.row.total_points),
      winner: higher(a.row.total_points, b.row.total_points),
    },
    {
      label: "Form",
      aDisplay: fmt(a.row.form),
      bDisplay: fmt(b.row.form),
      winner: higher(a.row.form, b.row.form),
    },
    {
      label: "Points / game",
      aDisplay: fmt(a.row.points_per_game),
      bDisplay: fmt(b.row.points_per_game),
      winner: higher(a.row.points_per_game, b.row.points_per_game),
    },
    {
      label: "Points per £m",
      aDisplay: fmt(ppmA),
      bDisplay: fmt(ppmB),
      winner: higher(ppmA, ppmB),
    },
    {
      // NEUTRAL, deliberately. Cheaper is not better — a £4.5m defender and a
      // £14m forward are not competing on price, and highlighting one would
      // assert something the number does not say.
      label: "Price",
      aDisplay: `£${a.row.price.toFixed(1)}m`,
      bDisplay: `£${b.row.price.toFixed(1)}m`,
      winner: null,
    },
    {
      // NEUTRAL too, and this one matters more. High ownership is safety,
      // low ownership is upside; which the reader wants is the reader's call.
      label: "Owned by",
      aDisplay: a.row.ownership == null ? DASH : `${fmt(a.row.ownership)}%`,
      bDisplay: b.row.ownership == null ? DASH : `${fmt(b.row.ownership)}%`,
      winner: null,
    },
  ];
}

function PlayerIdentity({
  player,
  colour,
  align,
}: {
  player: FplComparePlayer;
  colour: string;
  align: "left" | "right";
}) {
  const wash = player.club?.colour
    ? lightenIfVisible(player.club.colour)
    : colour;
  const right = align === "right";

  return (
    <div
      className={`flex items-center gap-2.5 rounded-[var(--radius-card)] px-3 py-2.5 ${
        right ? "flex-row-reverse text-right" : "text-left"
      }`}
      style={{
        background: `linear-gradient(${right ? "270deg" : "90deg"}, ${wash}14, transparent)`,
      }}
    >
      <span className="relative size-11 shrink-0 overflow-hidden rounded-full bg-text-primary/[0.04] text-[14px]">
        <FplPlayerPhoto
          fplCode={player.row.fpl_code}
          ourPhotoUrl={player.row.photo_url}
          positionShort={player.position}
        />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[14px] font-semibold leading-tight text-text-primary">
          {player.row.web_name}
        </p>
        <p className="mt-0.5 truncate font-mono text-[11px] uppercase tracking-wide text-text-primary/45">
          {player.position} · {player.club?.shortName ?? player.row.club_short}
        </p>
      </div>
    </div>
  );
}

/**
 * Reserves the band's height while it streams, so the heatmap below does not
 * jump when it lands. Roughly the real height rather than exactly: a pairing
 * that turns out not to be FPL collapses this to nothing, which is a shrink
 * the reader never sees because it happens before paint.
 */
export function CompareFplSkeleton() {
  return (
    <div
      className="h-[280px] animate-pulse rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018]"
      aria-hidden
    />
  );
}

export async function CompareFplSection({
  lensIdA,
  lensIdB,
  cA,
  cB,
  shareFilename,
  shareTitle,
  exportContext,
  preview = false,
}: Props) {
  const pair = await getFplComparePair(lensIdA, lensIdB);
  if (!pair) return null;

  const rows = headlineRows(pair.a, pair.b);
  const crossPosition = pair.a.position !== pair.b.position;

  // Shareable wraps the band INSIDE the gate, never around this component: a
  // La Liga pairing returns null above, and a share button around nothing
  // would be the one visible trace of a band that does not exist.
  //
  // The export captures what is on screen, so the collapsed "More FPL detail"
  // stays out of it — the PNG is the argument (form, fixtures, club), which is
  // what anyone sharing a head-to-head is sharing.
  const band = (
    <section
      aria-labelledby="compare-fpl-heading"
      className="overflow-hidden rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018]"
    >
      <div className="border-b border-white/[0.04] px-3 py-3 sm:px-4">
        <h2
          id="compare-fpl-heading"
          className="font-mono text-[12px] font-semibold uppercase tracking-widest text-text-primary/70"
        >
          {preview ? "Head to head" : "Fantasy Premier League"}
        </h2>
        <p className="mt-1 text-[12px] leading-relaxed text-text-primary/45">
          {preview
            ? `Which of these two to own, after gameweek ${pair.event}.`
            : `Which of these two to own — after gameweek ${pair.event}.`}
          {crossPosition && (
            <>
              {" "}
              They are registered in different positions ({
                pair.a.position
              } and {pair.b.position}), so the game scores them differently.
            </>
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 px-2 py-3 sm:gap-3 sm:px-3">
        <PlayerIdentity player={pair.a} colour={cA} align="left" />
        <PlayerIdentity player={pair.b} colour={cB} align="right" />
      </div>

      <CompareFplBlockHeading title="Season so far" />
      <div className="divide-y divide-white/[0.03]">
        {rows.map((row) => (
          <CompareFplRow
            key={row.label}
            row={row}
            cA={cA}
            cB={cB}
            names={[pair.a.row.web_name, pair.b.row.web_name]}
          />
        ))}
      </div>

      <CompareFplForm pair={pair} cA={cA} cB={cB} />

      <CompareFplFixtures
        a={pair.a}
        b={pair.b}
        clubs={pair.clubs}
        cA={cA}
        cB={cB}
        neutral={preview}
      />

      <CompareFplClub a={pair.a} b={pair.b} cA={cA} cB={cB} neutral={preview} />

      {!preview && <CompareFplDetail a={pair.a} b={pair.b} cA={cA} cB={cB} />}
    </section>
  );

  if (preview) return band;

  return (
    <Shareable
      filename={shareFilename ?? "flickstat-compare-fpl"}
      shareTitle={shareTitle}
      bgColor="#0a0a0a"
      exportContext={exportContext}
    >
      {band}
    </Shareable>
  );
}
