import Image from "next/image";
import Link from "next/link";
import type { PlayerWithStats } from "@/types/player";

interface PerformerCardProps {
  label: string;
  tag: string;
  player: PlayerWithStats;
  statValue: string;
  statLabel: string;
  secondaryValue?: string;
  secondaryLabel?: string;
}

function PerformerCard({ label, tag, player, statValue, statLabel, secondaryValue, secondaryLabel }: PerformerCardProps) {
  const colour = player.colour_primary ?? "#2e2b2c";
  const slug = player.normalized_name?.replace(/ /g, "-") ?? "";

  return (
    <Link href={`/player/${slug}`} className="block">
      <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative hover:bg-text-primary/[0.025] transition-colors">
        <div className="absolute inset-0 pointer-events-none" style={{ background: `linear-gradient(135deg, ${colour}08 0%, transparent 60%)` }} />

        <div className="relative p-3.5">
          {/* Tag */}
          <p className="font-mono text-[9px] uppercase tracking-[2px] text-text-primary/[0.1] mb-2.5">{tag}</p>

          <div className="flex items-center gap-3">
            {/* Photo */}
            <div className="relative w-11 h-11 rounded-lg overflow-hidden bg-text-primary/[0.03] border border-text-primary/[0.04] shrink-0">
              {player.photo_url ? (
                <Image src={player.photo_url} alt={player.name} fill sizes="44px" className="object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-text-primary/15 text-lg font-bold">
                  {player.name.charAt(0)}
                </div>
              )}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-bold text-text-primary/70 truncate">{player.name}</p>
              <p className="text-[10px] text-text-primary/25 mt-0.5">{player.position} · {player.team_name}</p>
            </div>

            {/* Stat */}
            <div className="text-right shrink-0">
              <p className="font-mono text-[18px] font-black text-text-primary/70 leading-none">{statValue}</p>
              <p className="font-mono text-[9px] uppercase tracking-[1px] text-text-primary/15 mt-0.5">{statLabel}</p>
              {secondaryValue && (
                <p className="font-mono text-[10px] text-text-primary/25 mt-0.5">
                  {secondaryValue} <span className="text-[9px] text-text-primary/12">{secondaryLabel}</span>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}

interface Props {
  scorers: PlayerWithStats[];
  creators: PlayerWithStats[];
}

export function TopPerformers({ scorers, creators }: Props) {
  // Find best per position from the scorers pool (sorted by goals)
  const findByPosition = (positions: string[]): PlayerWithStats | undefined =>
    scorers.find((p) => positions.some((pos) => p.position?.includes(pos)));

  const topGK = findByPosition(["Goalkeeper"]);
  const topDEF = findByPosition(["Centre-Back", "Left-Back", "Right-Back", "Defender"]);
  const topMID = creators[0] || findByPosition(["Midfielder", "Central Midfield", "Attacking Midfield", "Defensive Midfield"]);
  const topFWD = scorers[0]; // Already sorted by goals

  const performers: (PerformerCardProps | null)[] = [
    topFWD
      ? {
          label: "Forward",
          tag: "Top Forward",
          player: topFWD,
          statValue: String(topFWD.goals_us ?? 0),
          statLabel: "Goals",
          secondaryValue: Number(topFWD.npxg_us ?? 0).toFixed(1),
          secondaryLabel: "xG",
        }
      : null,
    topMID
      ? {
          label: "Midfielder",
          tag: "Top Midfielder",
          player: topMID,
          statValue: Number(topMID.xa_us ?? 0).toFixed(1),
          statLabel: "xA",
          secondaryValue: String(topMID.assists_us ?? 0),
          secondaryLabel: "Assists",
        }
      : null,
    topDEF
      ? {
          label: "Defender",
          tag: "Top Defender",
          player: topDEF,
          statValue: Number(topDEF.overall_rating_ws ?? 0).toFixed(2),
          statLabel: "Rating",
          secondaryValue: String(topDEF.goals_us ?? 0),
          secondaryLabel: "Goals",
        }
      : null,
    topGK
      ? {
          label: "Goalkeeper",
          tag: "Top Goalkeeper",
          player: topGK,
          statValue: Number(topGK.overall_rating_ws ?? 0).toFixed(2),
          statLabel: "Rating",
        }
      : null,
  ];

  const valid = performers.filter(Boolean) as PerformerCardProps[];
  if (valid.length === 0) return null;

  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25 mb-3">
        Top Performers &middot; By Position
      </p>
      <div className="space-y-2">
        {valid.map((p) => (
          <PerformerCard key={p.label} {...p} />
        ))}
      </div>
    </div>
  );
}
