/**
 * Contract expiry, from Transfermarkt.
 *
 * WHY THIS IS NOT A PROGRESS BAR, which is the obvious way to draw it. A
 * progress bar says "this player is 60% through his contract", and that claim
 * needs two dates. We scrape one: `contract_expires_tm`. There is no signing
 * date in raw_transfermarkt_players and no other table carries one, so the
 * start would have to be invented — assume a five-year deal, or back-date from
 * the transfer that brought him in. Either way the bar's filled portion would
 * be a guess rendered at the same fidelity as the date beside it, and a reader
 * cannot tell which half of the card we actually know.
 *
 * So the bar measures the thing we DO know: how much time is left, against a
 * stated five-year scale that is labelled on the axis. It fills from the right
 * and drains as the contract runs down, which is also the direction the
 * football meaning runs — a short bar is the interesting one.
 *
 * The colour carries the status rather than decorating it. Club primary while
 * a deal is comfortable, amber once it is inside the window where the player's
 * situation starts driving transfer talk, red when it has run out. Those
 * thresholds are the real ones:
 *
 *   - INSIDE 6 MONTHS a player can sign a pre-contract with a foreign club, so
 *     from January of the final season the club has lost control of the outcome.
 *   - INSIDE 18 MONTHS is the last summer a fee can realistically be recovered;
 *     after that the leverage is gone.
 *
 * 86% of our Transfermarkt rows carry an expiry. The rest render nothing at
 * all rather than an empty card — Mohamed Salah is one of them, and a card
 * reading "Contract —" on a player of that profile looks like a fault rather
 * than a gap in a third party's data.
 */

interface ContractCardProps {
  /** `contract_expires_tm`, an ISO date. Null for ~14% of players. */
  contractExpires: string | null;
  /** Club primary colour, used only for the healthy state. */
  teamColour: string | null;
  className?: string;
}

/** The bar's full width, in months. Five years covers all but a handful. */
const SCALE_MONTHS = 60;

/** Pre-contract window: a player may talk to foreign clubs inside this. */
const CRITICAL_MONTHS = 6;

/** Last window in which a fee is realistically recoverable. */
const WARNING_MONTHS = 18;

function monthsUntil(iso: string): number | null {
  const end = new Date(iso);
  if (Number.isNaN(end.getTime())) return null;
  const now = new Date();
  const months =
    (end.getUTCFullYear() - now.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - now.getUTCMonth()) +
    // Part-months count, so a deal ending in three weeks doesn't read as 0.
    (end.getUTCDate() >= now.getUTCDate() ? 0 : -1);
  return months;
}

/** "3 yr 10 mo" / "8 mo" / "1 yr". Never "0 yr 8 mo". */
function formatRemaining(months: number): string {
  if (months <= 0) return "expired";
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} mo`;
  if (m === 0) return `${y} yr`;
  return `${y} yr ${m} mo`;
}

/** "30 Jun 2029" — day included because expiries cluster on Jun 30. */
function formatExpiry(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function ContractCard({
  contractExpires,
  teamColour,
  className,
}: ContractCardProps) {
  if (!contractExpires) return null;
  const months = monthsUntil(contractExpires);
  if (months == null) return null;

  const expired = months <= 0;
  const critical = !expired && months <= CRITICAL_MONTHS;
  const warning = !expired && !critical && months <= WARNING_MONTHS;

  const colour = expired
    ? "#c2605a"
    : critical
      ? "#e0a45e"
      : warning
        ? "#d8c07a"
        : teamColour || "#8ab4a0";

  const status = expired
    ? "Contract expired"
    : critical
      ? "Free to sign a pre-contract abroad"
      : warning
        ? "Final 18 months — last window to recover a fee"
        : "Under contract";

  // Clamped both ends: a 9-year deal (we hold one to 2035) would otherwise
  // overflow the track, and an expired one must still show an empty bar
  // rather than a negative width.
  const fillPct = Math.max(0, Math.min(100, (months / SCALE_MONTHS) * 100));

  return (
    <div className={className}>
      <h2 className="text-text-muted text-[12px] uppercase tracking-widest font-semibold mb-3">
        Contract
      </h2>
      <div
        className="rounded-[var(--radius-card)] border border-white/[0.06] p-4"
        style={{ background: "#0a0a0a" }}
      >
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            <p className="text-white/30 text-[11px] font-mono uppercase tracking-wider font-semibold">
              Expires
            </p>
            <p className="text-[#e8e8e8] text-[15px] font-medium mt-1 tabular-nums">
              {formatExpiry(contractExpires)}
            </p>
          </div>
          <p
            className="font-mono text-[15px] font-semibold tabular-nums shrink-0"
            style={{ color: colour, textShadow: `0 0 12px ${colour}55` }}
          >
            {formatRemaining(months)}
          </p>
        </div>

        {/* Time remaining on a fixed scale. The scale is labelled beneath so
            the bar states its own units — without that it reads as a
            percentage of the contract, which is the claim we cannot make. */}
        <div
          className="mt-3 h-[6px] rounded-full bg-white/[0.06] overflow-hidden"
          role="img"
          aria-label={`${formatRemaining(months)} remaining, on a ${SCALE_MONTHS / 12}-year scale`}
        >
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.max(fillPct, expired ? 0 : 2)}%`,
              background: `linear-gradient(90deg, ${colour}99, ${colour})`,
            }}
          />
        </div>
        <div className="flex justify-between mt-1.5">
          <span className="text-white/25 text-[10px] font-mono">now</span>
          <span className="text-white/25 text-[10px] font-mono">
            {SCALE_MONTHS / 12} yrs+
          </span>
        </div>

        <p className="text-text-primary/40 text-[12px] leading-relaxed mt-2.5">
          {status}
        </p>
      </div>
    </div>
  );
}
