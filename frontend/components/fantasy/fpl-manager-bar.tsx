import type { FplSquad } from "@/lib/queries/fpl-team";

/**
 * The KPI strip above the pitch.
 *
 * Mono numbers under mono micro-labels, the house data-label pattern from
 * `manager-id-form.tsx`. 11px is reserved for the decorative labels; every
 * value stays at 12px or above, per the no-tiny-text rule in frontend/CLAUDE.md.
 *
 * THE VALUE DELTA IS NOT COLOUR ALONE. It carries an arrow glyph, a sign, and a
 * colour — three signals for one fact — because "don't convey information by
 * colour alone" is the highest-severity accessibility rule in the house UX set,
 * and a red/green number is the textbook violation of it.
 *
 * A NULL DELTA RENDERS NOTHING. There is no previous gameweek to compare
 * against in GW1, or for a manager who joined late. A flat `0.0` there would
 * assert "your value did not change", which we do not know — absence is the
 * honest rendering.
 *
 * MONEY IS FORMATTED HERE, ONCE. `FplSquadSummary` holds plain numbers in £m,
 * so `£{teamValue}` renders `£100.7` but `£{bank}` renders `£0` rather than
 * `£0.0`. Every money figure goes through `money()`.
 */

function money(v: number): string {
  return `£${v.toFixed(1)}m`;
}

function rank(v: number | null): string {
  return v === null ? "—" : v.toLocaleString("en-GB");
}

function Stat({
  label,
  value,
  title,
  children,
}: {
  label: string;
  value?: string;
  title?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5" title={title}>
      <span className="font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-text-primary/35">
        {label}
      </span>
      <span className="font-mono text-[15px] font-semibold leading-none text-text-primary/90 md:text-[17px]">
        {children ?? value}
      </span>
    </div>
  );
}

function ValueDelta({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  const rising = delta > 0;
  const flat = delta === 0;
  return (
    <span
      className={`ml-1.5 inline-flex items-baseline gap-0.5 text-[12px] font-bold ${
        flat ? "text-text-primary/40" : rising ? "text-result-win" : "text-result-loss"
      }`}
      title={
        flat
          ? "Unchanged since last gameweek"
          : `${rising ? "Up" : "Down"} £${Math.abs(delta).toFixed(1)}m since last gameweek`
      }
    >
      <span aria-hidden="true">{flat ? "→" : rising ? "▲" : "▼"}</span>
      <span>
        {rising ? "+" : flat ? "" : "−"}
        {Math.abs(delta).toFixed(1)}
      </span>
    </span>
  );
}

export function FplManagerBar({ squad }: { squad: FplSquad }) {
  const { summary, entry, gameweek } = squad;
  const hit = summary.transfersCost > 0;
  // Matches are being played: somebody has taken the field and FPL has not
  // signed the gameweek off yet. `finished` alone is not enough — it flips
  // before bonus is confirmed, and the numbers still move in that window.
  const live = summary.hasLivePoints && !gameweek.data_checked;
  const pending = summary.provisionalBonusPoints;

  return (
    <section
      aria-label="Team summary"
      className="rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-4 md:px-6"
    >
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-[18px] font-black tracking-tight text-text-primary/90 md:text-[21px]">
          {entry.name}
        </h1>
        <span className="text-[13px] text-text-primary/40">
          {entry.player_first_name} {entry.player_last_name}
        </span>
        <span className="ml-auto flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[1.5px] text-accent/70">
          {live && (
            // A pulsing dot is the one place animation earns its keep here: it
            // says the numbers below will change on their own, which is the
            // difference between this page and a scorecard.
            <span className="flex items-center gap-1.5 text-result-win">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-result-win motion-safe:animate-pulse"
              />
              Live
            </span>
          )}
          {gameweek.name}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
        <Stat
          label={live ? "Live points" : "GW points"}
          title={[
            hit ? `Includes a −${summary.transfersCost} hit for transfers` : "",
            pending > 0
              ? `${pending} more from bonus FPL has not awarded yet, projected from BPS`
              : "",
          ]
            .filter(Boolean)
            .join(". ")}
        >
          {summary.gameweekPoints}
          {hit && (
            <span className="ml-1 text-[12px] font-bold text-result-loss">
              −{summary.transfersCost}
            </span>
          )}
          {/* PENDING BONUS IS NOT ADDED IN. `gameweekPoints` is FPL's own
              number and has to keep matching the FPL app; folding a projection
              into it would put the two out of step with no visible cause.
              Shown beside it, in the accent, as the thing still to come. */}
          {pending > 0 && (
            <span className="ml-1.5 text-[12px] font-bold text-accent">+{pending}</span>
          )}
        </Stat>
        <Stat label="Total" value={String(summary.totalPoints)} />
        <Stat label="Overall rank" value={rank(summary.overallRank)} />
        <Stat label="GW rank" value={rank(summary.gameweekRank)} />
        <Stat
          label="Team value"
          title="FPL's team value — squad cost plus money in the bank"
        >
          {money(summary.teamValue)}
          <ValueDelta delta={summary.valueDelta} />
        </Stat>
        <Stat
          label="In the bank"
          value={money(summary.bank)}
          title={`Squad cost ${money(summary.squadCost)} + bank ${money(
            summary.bank,
          )} = team value ${money(summary.teamValue)}`}
        />
      </div>
    </section>
  );
}
