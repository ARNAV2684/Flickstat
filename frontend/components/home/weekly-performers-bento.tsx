import type { DummyPerformerCard } from "@/lib/home/dummy-performers";
import {
  VARIANT_CONFIG,
  getStats,
  getHeroViz,
  formatMatchContext,
} from "./stat-card";

/**
 * Bento layout ("1a" in the Top Performers design doc) for the four sample
 * leagues that don't have live gameweek data yet (La Liga, Bundesliga,
 * Serie A, Ligue 1). Premier League keeps the horizontal <StatCarousel> —
 * it's real, exportable data and the carousel's per-card <Shareable> export
 * path only makes sense for cards a user actually wants to share.
 *
 * One award (golden-boot, this league's shooter) anchors the block as a
 * tall feature card; the other four arrange around it — two wide cards
 * (creative + defensive) and two square cards (dribble + save) — so all
 * five awards are visible at once with no carousel/scroll needed.
 *
 * Reuses the same per-variant stat/viz derivation as <StatCard> (exported
 * from stat-card.tsx) so the numbers and hero visualizations are pixel-
 * identical to what the live PL carousel renders — only the card shapes
 * differ here.
 */

interface Props {
  /** DUMMY_PERFORMERS[league] — always [shooter, creator, dribbler, keeper, defender]. */
  cards: DummyPerformerCard[];
}

export function WeeklyPerformersBento({ cards }: Props) {
  const [feature, wide1, sq1, sq2, wide2] = cards;
  if (!feature || !wide1 || !sq1 || !sq2 || !wide2) return null;

  return (
    <div
      className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[repeat(3,minmax(0,1fr))] md:h-[540px]"
    >
      <div className="md:col-start-1 md:row-start-1 md:row-span-3">
        <FeatureCard card={feature} />
      </div>
      <div className="md:col-start-2 md:col-span-2 md:row-start-1">
        <WideCard card={wide1} />
      </div>
      <div className="md:col-start-2 md:row-start-2">
        <SquareCard card={sq1} />
      </div>
      <div className="md:col-start-3 md:row-start-2">
        <SquareCard card={sq2} />
      </div>
      <div className="md:col-start-2 md:col-span-2 md:row-start-3">
        <WideCard card={wide2} />
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Shared bits
   ══════════════════════════════════════════════════════════════════════ */

function InitialsBadge({
  name,
  colour,
  size,
}: {
  name: string;
  colour: string;
  size: number;
}) {
  return (
    <div
      className="shrink-0 rounded-full flex items-center justify-center font-mono font-black"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        color: "rgba(255,255,255,0.9)",
        background: `${colour}33`,
        border: `1px solid ${colour}66`,
        boxShadow: `0 0 14px ${colour}22`,
      }}
    >
      {name.charAt(0)}
    </div>
  );
}

function CardShell({
  colour,
  className,
  children,
}: {
  colour: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`relative h-full rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden ${className ?? ""}`}
    >
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: `linear-gradient(135deg, ${colour}14 0%, transparent 55%)` }}
      />
      <div className="relative h-full flex flex-col">{children}</div>
      <div
        className="h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${colour}55, transparent)` }}
      />
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Feature — tall card, spans the full grid height
   ══════════════════════════════════════════════════════════════════════ */

function FeatureCard({ card }: { card: DummyPerformerCard }) {
  const { variant, player, viz } = card;
  const colour = player.colour_primary ?? "#2e2b2c";
  const stats = getStats(variant, player);
  const hero = getHeroViz(variant, colour, viz);
  const matchContext = formatMatchContext(player);

  return (
    <CardShell colour={colour} className="min-h-[240px] md:min-h-0">
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-accent">
          {VARIANT_CONFIG[variant].tag}
        </p>
      </div>

      <div className="relative flex-1 min-h-[110px] mx-4 mt-3 rounded-lg overflow-hidden">
        {hero}
      </div>

      <div className="flex items-center gap-3 px-4 pt-3">
        <InitialsBadge name={player.name} colour={colour} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-black tracking-tight text-text-primary/92 leading-tight truncate">
            {player.name}
          </p>
          <p className="text-[11px] text-text-primary/35 truncate">
            {player.position} &middot; {player.team_name}
          </p>
          {matchContext && (
            <p className="text-[10px] font-medium truncate" style={{ color: `${colour}cc` }}>
              {matchContext}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 mx-4 h-px bg-text-primary/[0.05]" />

      <div className="flex items-end gap-6 px-4 py-3.5">
        {stats.map((s, i) => (
          <div key={i} className="flex flex-col gap-1">
            <span className="font-mono text-[26px] font-black leading-none text-text-primary/95 tabular-nums">
              {s.value}
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[1px] text-text-primary/30 whitespace-nowrap">
              {s.label}
            </span>
          </div>
        ))}
      </div>
    </CardShell>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Wide — info on the left, viz on the right, spans 2 columns
   ══════════════════════════════════════════════════════════════════════ */

function WideCard({ card }: { card: DummyPerformerCard }) {
  const { variant, player, viz } = card;
  const colour = player.colour_primary ?? "#2e2b2c";
  const stats = getStats(variant, player);
  const hero = getHeroViz(variant, colour, viz);

  return (
    <CardShell colour={colour} className="min-h-[150px] md:min-h-0">
      <div className="flex-1 flex min-h-0">
        <div className="flex-1 min-w-0 flex flex-col justify-between px-3.5 py-3">
          <div className="flex flex-col gap-2">
            <p className="font-mono text-[9px] font-bold uppercase tracking-[1.6px] text-text-primary/30">
              {VARIANT_CONFIG[variant].tag}
            </p>
            <div className="flex items-center gap-2.5 min-w-0">
              <InitialsBadge name={player.name} colour={colour} size={30} />
              <div className="min-w-0">
                <p className="text-[14px] font-black tracking-tight text-text-primary/92 leading-tight truncate">
                  {player.name}
                </p>
                <p className="text-[10px] text-text-primary/35 truncate">
                  {player.position} &middot; {player.team_name}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-end gap-4">
            {stats.map((s, i) => (
              <div key={i} className="flex flex-col gap-0.5">
                <span className="font-mono text-[20px] font-black leading-none text-text-primary/92 tabular-nums">
                  {s.value}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-[1px] text-text-primary/28 whitespace-nowrap">
                  {s.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="w-[38%] max-w-[200px] shrink-0 p-2.5">
          <div className="relative w-full h-full min-h-[90px] rounded-md overflow-hidden">{hero}</div>
        </div>
      </div>
    </CardShell>
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Square — compact, viz stacked over name + hero stat
   ══════════════════════════════════════════════════════════════════════ */

function SquareCard({ card }: { card: DummyPerformerCard }) {
  const { variant, player, viz } = card;
  const colour = player.colour_primary ?? "#2e2b2c";
  const stats = getStats(variant, player);
  const primaryStat = stats[0];
  const hero = getHeroViz(variant, colour, viz);

  return (
    <CardShell colour={colour} className="min-h-[190px] md:min-h-0">
      <div className="flex flex-col flex-1 min-h-0 p-3">
        <p className="font-mono text-[9px] font-bold uppercase tracking-[1.6px] text-text-primary/30 truncate">
          {VARIANT_CONFIG[variant].tag}
        </p>

        <div className="relative flex-1 min-h-[64px] my-2 rounded-md overflow-hidden">{hero}</div>

        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] font-black tracking-tight text-text-primary/90 leading-tight truncate">
              {player.name}
            </p>
            <p className="text-[10px] text-text-primary/35 truncate">{player.team_name}</p>
          </div>
          {primaryStat && (
            <div className="flex flex-col items-end gap-0.5 shrink-0">
              <span className="font-mono text-[19px] font-black leading-none text-text-primary/92 tabular-nums">
                {primaryStat.value}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[1px] text-text-primary/28 whitespace-nowrap">
                {primaryStat.label}
              </span>
            </div>
          )}
        </div>
      </div>
    </CardShell>
  );
}
