import Image from "next/image";
import type { StatCardVariant, StatCardPlayer, StatCardVizPayload } from "./stat-card";
import {
  VARIANT_CONFIG,
  getStats,
  getHeroViz,
  formatMatchContext,
} from "./stat-card";

/**
 * Bento layout ("1a" in the Top Performers design doc), shared by every
 * league in "This Week's Top Performers".
 *
 * One award (golden-boot, the league's shooter) anchors the block as a tall
 * feature card; the other four arrange around it — two wide cards (creative
 * + defensive) and two square cards (dribble + save) — so all five awards
 * are visible at once with no carousel/scroll needed.
 *
 * `BentoGrid` + `FeatureCard`/`WideCard`/`SquareCard` are exported
 * separately from the `WeeklyPerformersBento` convenience wrapper because
 * Premier League (live data) needs each card wrapped in a player <Link> —
 * see app/leagues/[competition]/home-content.tsx — while the four sample
 * leagues render the cards bare (DUMMY_PERFORMERS cards are intentionally
 * inert, no player page to link to).
 *
 * Card content reuses the same per-variant stat/viz derivation as
 * <StatCard> (exported from stat-card.tsx) so the numbers and hero
 * visualizations are pixel-identical to before — only the card shapes
 * differ here.
 */

export interface BentoCardData {
  variant: StatCardVariant;
  player: StatCardPlayer;
  viz: StatCardVizPayload;
}

/** "Position · Team", dropping the team half when it's not linked yet (e.g.
 *  La Liga players still missing their current_team_id join) rather than
 *  rendering a literal "· null". */
function metaLine(position: string | null | undefined, teamName: string | null | undefined): string {
  return [position, teamName].filter(Boolean).join(" · ");
}

/* ══════════════════════════════════════════════════════════════════════
   Grid — five named slots (feature/wide1/sq1/sq2/wide2) laid out in the
   bento shape. Slot content is fully caller-controlled so PL can wrap each
   one in a player <Link> while sample leagues pass the bare cards straight
   through.
   ══════════════════════════════════════════════════════════════════════ */

interface BentoGridProps {
  feature: React.ReactNode;
  wide1: React.ReactNode;
  sq1: React.ReactNode;
  sq2: React.ReactNode;
  wide2: React.ReactNode;
}

export function BentoGrid({ feature, wide1, sq1, sq2, wide2 }: BentoGridProps) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)_minmax(0,1fr)] md:grid-rows-[repeat(3,minmax(0,1fr))] md:h-[540px]">
      <div className="md:col-start-1 md:row-start-1 md:row-span-3">{feature}</div>
      <div className="md:col-start-2 md:col-span-2 md:row-start-1">{wide1}</div>
      <div className="md:col-start-2 md:row-start-2">{sq1}</div>
      <div className="md:col-start-3 md:row-start-2">{sq2}</div>
      <div className="md:col-start-2 md:col-span-2 md:row-start-3">{wide2}</div>
    </div>
  );
}

/**
 * Convenience wrapper for the four sample leagues — builds bare (non-link,
 * non-shareable) cards straight from a [shooter, creator, dribbler, keeper,
 * defender] tuple.
 */
export function WeeklyPerformersBento({ cards }: { cards: BentoCardData[] }) {
  const [feature, wide1, sq1, sq2, wide2] = cards;
  if (!feature || !wide1 || !sq1 || !sq2 || !wide2) return null;

  return (
    <BentoGrid
      feature={<FeatureCard card={feature} />}
      wide1={<WideCard card={wide1} />}
      sq1={<SquareCard card={sq1} />}
      sq2={<SquareCard card={sq2} />}
      wide2={<WideCard card={wide2} />}
    />
  );
}

/* ══════════════════════════════════════════════════════════════════════
   Shared bits
   ══════════════════════════════════════════════════════════════════════ */

/** Player photo when we have one, colour-tinted initials otherwise — same
 *  fallback <StatCard> and the other home cards use. */
function Avatar({
  photoUrl,
  name,
  colour,
  size,
}: {
  photoUrl?: string | null;
  name: string;
  colour: string;
  size: number;
}) {
  if (photoUrl) {
    return (
      <div
        className="relative shrink-0 rounded-full overflow-hidden"
        style={{ width: size, height: size, border: `1px solid ${colour}66`, boxShadow: `0 0 14px ${colour}22` }}
      >
        <Image src={photoUrl} alt={name} fill sizes={`${size}px`} className="object-cover" />
      </div>
    );
  }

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

export function FeatureCard({ card }: { card: BentoCardData }) {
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
        <Avatar photoUrl={player.photo_url} name={player.name} colour={colour} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-black tracking-tight text-text-primary/92 leading-tight truncate">
            {player.name}
          </p>
          <p className="text-[11px] text-text-primary/35 truncate">
            {metaLine(player.position, player.team_name)}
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

export function WideCard({ card }: { card: BentoCardData }) {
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
              <Avatar photoUrl={player.photo_url} name={player.name} colour={colour} size={30} />
              <div className="min-w-0">
                <p className="text-[14px] font-black tracking-tight text-text-primary/92 leading-tight truncate">
                  {player.name}
                </p>
                <p className="text-[10px] text-text-primary/35 truncate">
                  {metaLine(player.position, player.team_name)}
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

export function SquareCard({ card }: { card: BentoCardData }) {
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
            {player.team_name && (
              <p className="text-[10px] text-text-primary/35 truncate">{player.team_name}</p>
            )}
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
