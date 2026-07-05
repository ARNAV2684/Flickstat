import Image from "next/image";
import Link from "next/link";
import { wcPlayerHref } from "@/lib/constants/wc";
import { scoreColour } from "@/lib/utils/wc-grades";
import type { PrematchPlayerStar } from "@/lib/queries/wc/prematch";

/**
 * "Players to watch" — each side's standout players ranked by their average
 * tournament match rating, shown with that WC rating alongside their Flickstat
 * grade (an at-a-glance "how good at their role" score). Gives users an instant,
 * proprietary read on who matters in this matchup. Falls back to a value-based
 * headline pre-tournament, before any ratings exist.
 */

function formatValue(v: number | null): string {
  if (v == null) return "–";
  if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(0)}m`;
  if (v >= 1_000) return `€${(v / 1_000).toFixed(0)}k`;
  return `€${v}`;
}

/** One right-aligned stat cell — big number + tiny mono label beneath. */
function StatCell({
  value,
  label,
  colour,
}: {
  value: string;
  label: string;
  colour: string;
}) {
  return (
    <div className="shrink-0 text-center min-w-[46px]">
      <span
        className="inline-block rounded-lg px-2 py-1 font-mono text-[15px] font-black tabular-nums"
        style={{ background: `${colour}18`, color: colour }}
      >
        {value}
      </span>
      <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-text-primary/35">
        {label}
      </p>
    </div>
  );
}

function PlayerCard({
  star,
  colour,
}: {
  star: PrematchPlayerStar;
  colour: string;
}) {
  // Secondary context under the name: goals / assists so far, else value.
  const contribs: string[] = [];
  if (star.goals > 0) contribs.push(`${star.goals} G`);
  if (star.assists > 0) contribs.push(`${star.assists} A`);
  const subtitle =
    contribs.length > 0
      ? contribs.join(" · ")
      : star.rating == null && star.market_value_eur
        ? formatValue(star.market_value_eur)
        : star.position ?? "—";

  const inner = (
    <div className="flex items-center gap-3 rounded-xl px-3 py-3 hover:bg-text-primary/[0.03] transition-colors">
      {/* Photo */}
      <div
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full"
        style={{ background: `${colour}20` }}
      >
        {star.photo_url ? (
          <Image
            src={star.photo_url}
            alt={star.full_name}
            width={48}
            height={48}
            className="object-cover h-full w-full"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[14px] font-bold text-text-primary/30">
            {star.shirt_number ?? "?"}
          </div>
        )}
      </div>

      {/* Name + secondary line */}
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold text-text-primary/85 truncate">
          {star.full_name}
        </p>
        <p className="text-[11px] text-text-primary/40 truncate">{subtitle}</p>
      </div>

      {/* Rating + Flickstat grade (or the value fallback pre-tournament) */}
      <div className="flex shrink-0 items-start gap-1.5">
        {star.rating != null ? (
          <>
            <StatCell value={star.rating.toFixed(2)} label="Rating" colour={colour} />
            <StatCell
              value={star.grade != null ? `${star.grade}` : "–"}
              label="Grade"
              colour={star.grade != null ? scoreColour(star.grade) : "#9aa7b2"}
            />
          </>
        ) : (
          <StatCell
            value={star.market_value_eur ? formatValue(star.market_value_eur) : "–"}
            label="Value"
            colour={colour}
          />
        )}
      </div>
    </div>
  );

  if (star.slug) {
    return <Link href={wcPlayerHref(star.slug)}>{inner}</Link>;
  }
  return inner;
}

function TeamStars({
  stars,
  teamName,
  badgeUrl,
  colour,
}: {
  stars: PrematchPlayerStar[];
  teamName: string;
  badgeUrl: string | null;
  colour: string;
}) {
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2 mb-2 px-1">
        {badgeUrl && (
          <Image src={badgeUrl} alt="" width={18} height={18} className="object-contain" />
        )}
        <span className="text-[18px] font-semibold text-text-primary/70 truncate">
          {teamName}
        </span>
      </div>
      <div className="space-y-0.5">
        {stars.map((s) => (
          <PlayerCard key={s.lens_wc_player_id} star={s} colour={colour} />
        ))}
      </div>
    </div>
  );
}

export function WcPlayersToWatch({
  homeStars,
  awayStars,
  homeName,
  awayName,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
}: {
  homeStars: PrematchPlayerStar[];
  awayStars: PrematchPlayerStar[];
  homeName: string;
  awayName: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
}) {
  if (homeStars.length === 0 && awayStars.length === 0) return null;

  return (
    <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-5">
      <div className="pointer-events-none absolute bottom-1/2 left-0 right-1/2 top-0 rounded-tl-[var(--radius-card)] bg-gradient-to-br from-text-primary/[0.012] to-transparent" />

      <p className="relative mb-4 font-mono text-[11px] font-bold uppercase tracking-[2px] text-text-primary/40">
        Players to watch
      </p>

      <div className="relative flex flex-col md:flex-row gap-5">
        {homeStars.length > 0 && (
          <TeamStars stars={homeStars} teamName={homeName} badgeUrl={homeBadge} colour={homeColour} />
        )}
        {homeStars.length > 0 && awayStars.length > 0 && (
          <>
            <div className="hidden md:block w-px bg-text-primary/[0.06] self-stretch" />
            <div className="md:hidden h-px bg-text-primary/[0.06]" />
          </>
        )}
        {awayStars.length > 0 && (
          <TeamStars stars={awayStars} teamName={awayName} badgeUrl={awayBadge} colour={awayColour} />
        )}
      </div>
    </section>
  );
}
