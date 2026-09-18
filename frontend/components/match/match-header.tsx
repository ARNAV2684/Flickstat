import Link from "next/link";
import Image from "next/image";
import type { MatchProfile, MatchKeyEvent } from "@/types/match";
import { displayTeamName } from "@/lib/utils/team-name";

/** Score block and the spacer under it share one width so the goal columns align with the score. */
const SCORE_W = "w-[92px]";

/** Format ISO date string to "Fri 15 Aug 2025" style */
function formatMatchDate(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  return `${days[d.getUTCDay()]} ${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Group goals by player so multi-goal scorers show as "Saka 23', 78'" */
interface GoalLine {
  player_name: string;
  is_own_goal: boolean;
  minutes: number[];
}

function groupGoals(events: MatchKeyEvent[], side: "home" | "away"): GoalLine[] {
  const byKey = new Map<string, GoalLine>();
  for (const e of events) {
    if (e.event_type !== "Goal" || e.side !== side) continue;
    const key = `${e.player_name}::${e.is_own_goal ? "og" : "g"}`;
    const existing = byKey.get(key);
    if (existing) {
      existing.minutes.push(e.minute);
    } else {
      byKey.set(key, {
        player_name: e.player_name,
        is_own_goal: e.is_own_goal,
        minutes: [e.minute],
      });
    }
  }
  return Array.from(byKey.values()).map((g) => ({
    ...g,
    minutes: g.minutes.sort((a, b) => a - b),
  }));
}

interface Props {
  match: MatchProfile;
  keyEvents?: MatchKeyEvent[];
}

export function MatchHeader({ match, keyEvents = [] }: Props) {
  const homeColour = match.home_colour ?? "#2e2b2c";
  const awayColour = match.away_colour ?? "#2e2b2c";
  const played = match.home_score !== null && match.away_score !== null;
  const homeName = displayTeamName(match.home_team);
  const awayName = displayTeamName(match.away_team);

  const homeGoals = groupGoals(keyEvents, "home");
  const awayGoals = groupGoals(keyEvents, "away");
  const hasGoals = homeGoals.length > 0 || awayGoals.length > 0;

  return (
    <div
      className="relative rounded-[var(--radius-card)] overflow-hidden p-5 pb-5"
      style={{
        border: `1px solid rgba(var(--fs-ink-rgb),0.08)`,
        boxShadow: `inset 0 1px 0 rgba(var(--fs-ink-rgb),0.06), 0 4px 32px ${homeColour}18, 0 0 60px ${awayColour}10`,
      }}
    >
      {/* ─── Layer 1: Two-team colour base — home left, away right ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(110deg, ${homeColour} 0%, ${homeColour} 35%, ${awayColour} 65%, ${awayColour} 100%)`,
        }}
      />

      {/* ─── Layer 2: Dark glass overlay —
           heavier in the centre to keep the score legible,
           lighter on the team-colour sides so the colours show through ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(110deg,
            rgba(10,10,15,0.62) 0%,
            rgba(10,10,15,0.78) 22%,
            rgba(10,10,15,0.92) 50%,
            rgba(10,10,15,0.78) 78%,
            rgba(10,10,15,0.62) 100%
          )`,
        }}
      />

      {/* ─── Layer 3: Frost sheen — radial highlights on both top corners ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 55% 75% at 18% 0%, rgba(var(--fs-ink-rgb),0.10) 0%, transparent 55%),
            radial-gradient(ellipse 55% 75% at 82% 0%, rgba(var(--fs-ink-rgb),0.10) 0%, transparent 55%),
            linear-gradient(180deg, rgba(var(--fs-ink-rgb),0.05) 0%, rgba(var(--fs-ink-rgb),0.01) 30%, transparent 60%)
          `,
        }}
      />

      {/* ─── Layer 4: Subtle grain ─── */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* ─── Layer 5: Bottom dual-colour glow line ─── */}
      <div
        className="absolute bottom-0 left-0 right-0 h-px pointer-events-none"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${homeColour}80 30%, ${awayColour}80 70%, transparent 100%)`,
        }}
      />

      {/* ═══ CONTENT ═══ */}
      <div className="relative">
        {/* Competition + season */}
        <p className="font-mono text-[10px] font-bold uppercase tracking-[2px] text-text-primary/45 text-center mb-4">
          {match.competition ?? "Premier League"} · {match.season ?? "2025/26"}
        </p>

        {/* Teams + score row */}
        <div className="flex items-start justify-center gap-3">
          {/* Home team */}
          <div className="flex-1 flex flex-col items-center gap-2 min-w-0">
            <Link href={`/team/${match.home_team_slug}`}>
              {match.home_badge_url ? (
                <Image
                  src={match.home_badge_url}
                  alt={homeName}
                  width={56}
                  height={56}
                  className="w-[56px] h-[56px] object-contain hover:scale-105 transition-transform"
                  style={{ filter: `drop-shadow(0 0 14px ${homeColour}55)` }}
                />
              ) : (
                <div
                  className="w-[56px] h-[56px] rounded-full bg-text-primary/[0.04] border-2 flex items-center justify-center text-text-primary/40 text-xl font-bold"
                  style={{
                    borderColor: `${homeColour}50`,
                    boxShadow: `0 0 20px ${homeColour}30`,
                  }}
                >
                  {homeName.charAt(0)}
                </div>
              )}
            </Link>
            <Link
              href={`/team/${match.home_team_slug}`}
              className="text-[13px] font-extrabold tracking-tight text-center leading-tight line-clamp-2 hover:underline"
              style={{ color: "#ffffff" }}
            >
              {homeName}
            </Link>
          </div>

          {/* Score — fixed width so the goal columns below line up with it */}
          <div className={`shrink-0 ${SCORE_W} flex justify-center pt-3`}>
            {played ? (
              <p className="flex items-center gap-2.5 font-mono font-black text-[34px] leading-none tabular-nums text-text-primary">
                <span>{match.home_score}</span>
                <span className="text-[20px] font-bold text-text-primary/30">–</span>
                <span>{match.away_score}</span>
              </p>
            ) : (
              <p className="font-mono font-bold text-[13px] text-text-primary/30 pt-3">vs</p>
            )}
          </div>

          {/* Away team */}
          <div className="flex-1 flex flex-col items-center gap-2 min-w-0">
            <Link href={`/team/${match.away_team_slug}`}>
              {match.away_badge_url ? (
                <Image
                  src={match.away_badge_url}
                  alt={awayName}
                  width={56}
                  height={56}
                  className="w-[56px] h-[56px] object-contain hover:scale-105 transition-transform"
                  style={{ filter: `drop-shadow(0 0 14px ${awayColour}55)` }}
                />
              ) : (
                <div
                  className="w-[56px] h-[56px] rounded-full bg-text-primary/[0.04] border-2 flex items-center justify-center text-text-primary/40 text-xl font-bold"
                  style={{
                    borderColor: `${awayColour}50`,
                    boxShadow: `0 0 20px ${awayColour}30`,
                  }}
                >
                  {awayName.charAt(0)}
                </div>
              )}
            </Link>
            <Link
              href={`/team/${match.away_team_slug}`}
              className="text-[13px] font-extrabold tracking-tight text-center leading-tight line-clamp-2 hover:underline"
              style={{ color: "#ffffff" }}
            >
              {awayName}
            </Link>
          </div>
        </div>

        {/* Goals row — beneath scoreline, split by side; rows mirror across the score */}
        {hasGoals && (
          <div className="flex items-start justify-center gap-3 mt-4">
            {/* Home goals — right-aligned, content mirrored so bullet sits nearest the score */}
            <div className="flex-1 flex flex-col items-end gap-1.5 min-w-0">
              {homeGoals.map((g, i) => (
                <GoalLineRow key={`h-${i}`} goal={g} side="home" />
              ))}
            </div>

            {/* Centre spacer. Only as wide as the score block from sm up: on a
                phone the names need that width more than the columns need to
                line up with the score. */}
            <div className="shrink-0 w-2 sm:w-[92px]" />

            {/* Away goals — left-aligned */}
            <div className="flex-1 flex flex-col items-start gap-1.5 min-w-0">
              {awayGoals.map((g, i) => (
                <GoalLineRow key={`a-${i}`} goal={g} side="away" />
              ))}
            </div>
          </div>
        )}

        {/* Date line */}
        <p className="font-mono text-[10px] font-semibold text-text-primary/35 text-center mt-4 tracking-wide">
          {formatMatchDate(match.match_date)}
        </p>
      </div>
    </div>
  );
}

function GoalLineRow({ goal, side }: { goal: GoalLine; side: "home" | "away" }) {
  const minutes = goal.minutes.map((m) => `${m}'`).join(", ");
  const dot = (
    <span
      className="inline-block w-[5px] h-[5px] rounded-full shrink-0 mt-[6px]"
      style={{ background: "rgba(var(--fs-ink-rgb),0.55)" }}
    />
  );
  // The name WRAPS rather than truncating. On a phone each goal column is only
  // ~120px wide, and an ellipsis ate both the end of the name and the "(OG)"
  // marker that followed it ("Matías Ditur…" for Dituro's own goal).
  const name = (
    <span
      className={`min-w-0 text-[12px] font-semibold leading-tight text-text-primary/85 break-normal ${
        side === "home" ? "text-right" : "text-left"
      }`}
    >
      {goal.player_name}
    </span>
  );
  // Own goals get their own chip, outside the name, so it can never be cut
  // off — same red as the key-events timeline so the two read as one system.
  const og = goal.is_own_goal ? (
    <span className="shrink-0 font-mono text-[10px] font-bold leading-tight text-red-400/85 mt-px">
      OG
    </span>
  ) : null;
  const mins = (
    <span className="shrink-0 font-mono text-[11px] font-bold leading-tight text-text-primary/55 tabular-nums mt-px">
      {minutes}
    </span>
  );

  // Mirror across the score line: home shows [minutes OG name •], away shows [• name OG minutes].
  return (
    <div className={`flex items-start gap-1.5 max-w-full ${side === "home" ? "justify-end" : "justify-start"}`}>
      {side === "home" ? (
        <>
          {mins}
          {og}
          {name}
          {dot}
        </>
      ) : (
        <>
          {dot}
          {name}
          {og}
          {mins}
        </>
      )}
    </div>
  );
}
