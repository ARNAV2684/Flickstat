import Image from "next/image";
import Link from "next/link";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcPositionGroup, WcSquadPlayer } from "@/types/wc";

/**
 * Nation squad, grouped by position (GK/DEF/MID/FWD). Each player is a card
 * linking to their profile. (Formation / latest lineup will be added once the
 * tournament's match data lands.)
 */

const GROUPS: { key: WcPositionGroup; label: string }[] = [
  { key: "GK", label: "Goalkeepers" },
  { key: "DEF", label: "Defenders" },
  { key: "MID", label: "Midfielders" },
  { key: "FWD", label: "Forwards" },
];

function PlayerCard({
  player,
  accent,
}: {
  player: WcSquadPlayer;
  accent: string;
}) {
  const img = player.cutout_url ?? player.photo_url;
  return (
    <Link
      href={`/worldcup/player/${player.slug}`}
      className="flex items-center gap-3 rounded-[var(--radius-card)] border border-text-primary/[0.05] bg-text-primary/[0.02] px-3 py-2.5 transition-colors hover:bg-text-primary/[0.04]"
    >
      <div
        className="relative w-11 h-11 rounded-full overflow-hidden shrink-0 bg-text-primary/[0.05]"
        style={{ boxShadow: `inset 0 0 0 1px ${accent}33` }}
      >
        {img ? (
          <Image
            src={img}
            alt=""
            fill
            sizes="44px"
            className="object-cover object-top"
          />
        ) : (
          <span className="w-full h-full flex items-center justify-center text-[15px] font-black text-text-primary/30">
            {player.full_name.charAt(0)}
          </span>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[14px] font-semibold text-text-primary/90 truncate">
            {player.full_name}
          </span>
          {player.is_legend && (
            <span style={{ color: accent }} title="Legend" className="shrink-0 text-[11px]">
              ★
            </span>
          )}
        </div>
        <span className="block text-[12px] text-text-primary/40 truncate">
          {player.position ?? "—"}
          {player.club_team ? ` · ${player.club_team}` : ""}
        </span>
      </div>

      {player.shirt_number != null && (
        <span className="shrink-0 font-mono text-[15px] font-black text-text-primary/35 tabular-nums w-7 text-right">
          {player.shirt_number}
        </span>
      )}
    </Link>
  );
}

export function WcSquad({
  squad,
  accent,
}: {
  squad: WcSquadPlayer[];
  accent: string;
}) {
  if (squad.length === 0) return null;
  const sortShirt = (a: WcSquadPlayer, b: WcSquadPlayer) =>
    (a.shirt_number ?? 999) - (b.shirt_number ?? 999) ||
    a.full_name.localeCompare(b.full_name);

  return (
    <section>
      <h2 className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/25 mb-4">
        Squad
      </h2>
      <div className="space-y-6">
        {GROUPS.map(({ key, label }) => {
          const players = squad
            .filter((p) => p.positionGroup === key)
            .sort(sortShirt);
          if (players.length === 0) return null;
          return (
            <div key={key}>
              <p
                className="font-mono text-[12px] uppercase tracking-[1.5px] mb-2.5"
                style={{ color: `${WC_THEME.gold}` }}
              >
                {label}
                <span className="text-text-primary/25"> · {players.length}</span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {players.map((p) => (
                  <PlayerCard key={p.lens_wc_player_id} player={p} accent={accent} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
