import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcMatchHref } from "@/lib/constants/wc";
import type { WcBracketNode, WcMatchTeam } from "@/types/wc";

/**
 * One bracket match card. Whole card links to the match page (team names
 * aren't separately clickable here — the bracket is about progression, and
 * the dense tree can't host nested links). Shows resolved teams once known,
 * otherwise the slot label ("Winner Match 74"). Scores shown when finished.
 */

function Side({
  team,
  label,
  score,
  dim,
  finished,
}: {
  team: WcMatchTeam | null;
  label: string | null;
  score: number | null;
  dim: boolean;
  finished: boolean;
}) {
  const accent = team?.colour_primary ?? WC_THEME.neutralAccent;
  const text = team?.country_name ?? label ?? "TBD";

  return (
    <div
      className="flex items-center gap-2 px-2.5 py-1.5"
      style={{ borderLeft: `3px solid ${team ? accent : "transparent"}` }}
      title={text}
    >
      {team?.badge_url ? (
        <Image
          src={team.badge_url}
          alt=""
          width={18}
          height={18}
          className="object-contain shrink-0"
        />
      ) : (
        <span className="w-[18px] shrink-0" />
      )}
      <span
        className={`flex-1 min-w-0 truncate text-[13px] ${
          team ? "font-semibold" : "font-medium"
        } ${dim ? "text-white/40" : "text-white/90"}`}
      >
        {text}
      </span>
      {finished && score != null && (
        <span
          className={`font-mono text-[13px] shrink-0 ${
            dim ? "text-white/40" : "font-black text-white"
          }`}
        >
          {score}
        </span>
      )}
    </div>
  );
}

export function BracketMatchCard({
  node,
  emphasis,
}: {
  node: WcBracketNode;
  emphasis?: boolean;
}) {
  const finished = node.status === "finished";
  const homeWon =
    finished &&
    node.home_score != null &&
    node.away_score != null &&
    node.home_score > node.away_score;
  const awayWon =
    finished &&
    node.home_score != null &&
    node.away_score != null &&
    node.away_score > node.home_score;

  return (
    <Link
      href={wcMatchHref(node.match_no)}
      className="block rounded-[10px] border overflow-hidden transition hover:brightness-125"
      style={
        emphasis
          ? {
              borderColor: `${WC_THEME.gold}55`,
              background: `linear-gradient(135deg, ${WC_THEME.gold}12, rgba(255,255,255,0.02) 60%)`,
            }
          : {
              borderColor: "rgba(255,255,255,0.06)",
              background: "rgba(255,255,255,0.02)",
            }
      }
    >
      <Side
        team={node.home}
        label={node.home_slot_label}
        score={node.home_score}
        finished={finished}
        dim={awayWon}
      />
      <div className="h-px bg-white/[0.06]" />
      <Side
        team={node.away}
        label={node.away_slot_label}
        score={node.away_score}
        finished={finished}
        dim={homeWon}
      />
    </Link>
  );
}
