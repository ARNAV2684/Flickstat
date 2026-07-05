import Image from "next/image";
import type { MatchLineupPlayer } from "@/types/match";
import Link from "next/link";

interface Props {
  lineups: MatchLineupPlayer[];
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
  homeColour: string;
  awayColour: string;
  /** Base path for player profile links ("/player/" EPL, "/worldcup/player/" WC). */
  playerHrefBase?: string;
}

/**
 * Map WhoScored position codes to vertical layers (0 = GK, 5 = FW)
 * and horizontal bias (-1 = left, 0 = center, 1 = right).
 */
function positionLayer(pos: string): { layer: number; hBias: number } {
  switch (pos) {
    case "GK":
      return { layer: 0, hBias: 0 };
    case "DL":
      return { layer: 1, hBias: -1 };
    case "DC":
      return { layer: 1, hBias: 0 };
    case "DR":
      return { layer: 1, hBias: 1 };
    case "DML":
      return { layer: 2, hBias: -1 };
    case "DMC":
      return { layer: 2, hBias: 0 };
    case "DMR":
      return { layer: 2, hBias: 1 };
    case "ML":
      return { layer: 3, hBias: -1 };
    case "MC":
      return { layer: 3, hBias: 0 };
    case "MR":
      return { layer: 3, hBias: 1 };
    case "AML":
      return { layer: 4, hBias: -1 };
    case "AMC":
      return { layer: 4, hBias: 0 };
    case "AMR":
      return { layer: 4, hBias: 1 };
    case "FWL":
      return { layer: 5, hBias: -1 };
    case "FW":
      return { layer: 5, hBias: 0 };
    case "FWR":
      return { layer: 5, hBias: 1 };
    default:
      return { layer: 3, hBias: 0 };
  }
}

/** Check if a hex colour is white or near-white (e.g. #FFFFFF, #fff, #fafafa) */
function isWhiteColour(hex: string): boolean {
  const h = hex.replace("#", "");
  const full = h.length === 3
    ? h[0]+h[0]+h[1]+h[1]+h[2]+h[2]
    : h;
  const r = parseInt(full.substring(0, 2), 16);
  const g = parseInt(full.substring(2, 4), 16);
  const b = parseInt(full.substring(4, 6), 16);
  return r >= 240 && g >= 240 && b >= 240;
}

/** Get short surname from full name */
function surname(name: string): string {
  const parts = name.split(" ");
  return parts[parts.length - 1];
}

/** Build slug from player name */
function playerSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "-");
}

interface GroupedRow {
  layer: number;
  players: { player: MatchLineupPlayer; hBias: number }[];
}

function groupIntoRows(starters: MatchLineupPlayer[]): GroupedRow[] {
  const map = new Map<number, { player: MatchLineupPlayer; hBias: number }[]>();

  for (const p of starters) {
    const { layer, hBias } = positionLayer(p.position_ws);
    if (!map.has(layer)) map.set(layer, []);
    map.get(layer)!.push({ player: p, hBias });
  }

  // Sort rows by layer (GK first = 0) and within each row sort by hBias (left to right)
  return Array.from(map.entries())
    .sort(([a], [b]) => a - b)
    .map(([layer, players]) => ({
      layer,
      players: players.sort((a, b) => a.hBias - b.hBias),
    }));
}

function TeamFormation({
  starters,
  teamName,
  badge,
  colour,
  formation,
  invert,
  base,
}: {
  starters: MatchLineupPlayer[];
  teamName: string;
  badge: string | null;
  colour: string;
  formation: string;
  invert?: boolean;
  base: string;
}) {
  const rows = groupIntoRows(starters);
  // For the away team, reverse the row order so they face the opposite direction
  const displayRows = invert ? [...rows].reverse() : rows;

  return (
    <div>
      {/* Team header */}
      <div className="flex items-center justify-center gap-2 mb-3">
        {badge && (
          <Image src={badge} alt={teamName} width={20} height={20} className="object-contain" />
        )}
        <span className="text-[12px] text-text-primary/75 font-semibold">{teamName}</span>
        <span className="text-[10px] text-text-primary/45 font-mono font-bold">{formation}</span>
      </div>

      {/* Pitch container */}
      <div className="rounded-lg bg-text-primary/[0.015] border border-text-primary/[0.04] py-4 px-2">
        <div className="flex flex-col gap-4">
          {displayRows.map((row) => (
            <div
              key={row.layer}
              className="flex items-center justify-center gap-1"
            >
              {row.players.map((entry) => {
                // Prefer the explicit per-player slug (WC carries a collision-safe
                // slug); fall back to deriving it from the name (EPL).
                const slug = entry.player.player_slug ?? playerSlug(entry.player.player_name);
                return (
                  <Link
                    key={entry.player.player_id_ws}
                    href={`${base}${slug}`}
                    className="flex flex-col items-center w-[52px] group"
                  >
                    {/* Circle with shirt number */}
                    <div
                      className={`w-[28px] h-[28px] rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 transition-transform group-hover:scale-110 ${
                        isWhiteColour(colour) ? "text-black/60" : "text-text-primary/90"
                      }`}
                      style={{
                        background: `${colour}CC`,
                        boxShadow: `0 0 8px ${colour}40`,
                      }}
                    >
                      {entry.player.shirt_number ?? ""}
                    </div>
                    {/* Name */}
                    <span className="text-[9.5px] font-medium text-text-primary/60 mt-1 text-center leading-tight truncate w-full group-hover:text-text-primary/85 transition-colors">
                      {surname(entry.player.player_name)}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function FormationDisplay({
  lineups,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
  homeColour,
  awayColour,
  playerHrefBase = "/player/",
}: Props) {
  // RPC now resolves WS team names to canonical names, so direct match works
  const homeStarters = lineups.filter(
    (p) => p.team === homeTeam && p.is_starter
  );
  const awayStarters = lineups.filter(
    (p) => p.team === awayTeam && p.is_starter
  );

  // If no starters found (data issue), skip rendering
  if (homeStarters.length === 0 && awayStarters.length === 0) return null;

  const homeFormation = homeStarters[0]?.formation ?? "";
  const awayFormation = awayStarters[0]?.formation ?? "";

  return (
    <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] p-4 relative overflow-hidden">
      {/* Glass sheen */}
      <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

      <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/35 mb-4 relative">
        Lineups
      </p>

      <div className="space-y-6">
        {/* Home team — attacks upward (FW at top, GK at bottom) */}
        {homeStarters.length > 0 && (
          <TeamFormation
            starters={homeStarters}
            teamName={homeTeam}
            badge={homeBadge}
            colour={homeColour}
            formation={homeFormation}
            invert
            base={playerHrefBase}
          />
        )}

        {/* Away team — same orientation (FW at top, GK at bottom) */}
        {awayStarters.length > 0 && (
          <TeamFormation
            starters={awayStarters}
            teamName={awayTeam}
            badge={awayBadge}
            colour={awayColour}
            formation={awayFormation}
            invert
            base={playerHrefBase}
          />
        )}
      </div>
    </div>
  );
}
