import Image from "next/image";
import Link from "next/link";
import { wcGroupHref, wcTeamHref } from "@/lib/constants/wc";
import { KickoffTime } from "./kickoff-time";
import type { WcMatchDetail, WcMatchTeam } from "@/types/wc";
import type { MatchKeyEvent } from "@/types/match";
import type { WcMatchOutcome } from "@/lib/queries/wc/match-analysis";

/** Nobiliary particles kept with the surname ("van Dijk", "De Bruyne"). */
const NAME_PARTICLES = new Set([
  "van", "von", "de", "der", "den", "del", "della", "di", "da", "dos", "das",
  "do", "du", "la", "le", "el", "bin", "ibn", "al", "mac", "mc", "st",
]);

/**
 * Surname for the compact header scorer line (full names live in the timeline) —
 * matches the broadcast convention ("Haaland", "Østigård"). Keeps trailing
 * particles; single-token names (mononyms) are returned as-is. Romanised East-
 * Asian names where the family name is written first are an accepted limitation.
 */
function surname(full: string): string {
  const parts = full.trim().split(/\s+/);
  if (parts.length <= 1) return full.trim();
  let i = parts.length - 1;
  while (i > 0 && NAME_PARTICLES.has(parts[i - 1].toLowerCase().replace(/\.$/, ""))) i--;
  return parts.slice(i).join(" ");
}

/**
 * Minute with the correct convention per phase — extra time shows the real
 * minute (91-120+) with no prefix; regular time uses the "90+X" stoppage
 * convention past 90'. Checked PER EVENT (not a single match-level flag): a
 * match-level "is this match AET" boolean would wrongly apply the extra-time
 * format to a goal scored in regular time too. Without the phase check, a
 * 124' extra-time goal was rendered as "90+34'" (re-deriving the same minute
 * through the wrong formula).
 */
function fmtMinute(m: number, phase?: MatchKeyEvent["phase"]): string {
  if (phase === "extra_time") return `${m}'`;
  return m > 90 ? `90+${m - 90}'` : `${m}'`;
}

/** Group goals by player so a multi-goal scorer shows as "Quiñones 9', 42'". */
interface GoalLine {
  player_name: string;
  is_own_goal: boolean;
  minutes: { minute: number; phase: MatchKeyEvent["phase"] }[];
}

function groupGoals(events: MatchKeyEvent[], side: "home" | "away"): GoalLine[] {
  const byKey = new Map<string, GoalLine>();
  for (const e of events) {
    if (e.event_type !== "Goal") continue;
    // An own goal counts for the opponent — show it under the team that
    // benefited (with the scorer's name + "(OG)"), so each side's listed
    // goals match the scoreline.
    const goalSide = e.is_own_goal
      ? e.side === "home"
        ? "away"
        : "home"
      : e.side;
    if (goalSide !== side) continue;
    const key = `${e.player_name}::${e.is_own_goal ? "og" : "g"}`;
    const entry = { minute: e.minute, phase: e.phase };
    const existing = byKey.get(key);
    if (existing) existing.minutes.push(entry);
    else
      byKey.set(key, {
        player_name: e.player_name,
        is_own_goal: e.is_own_goal,
        minutes: [entry],
      });
  }
  return Array.from(byKey.values()).map((g) => ({
    ...g,
    minutes: g.minutes.sort((a, b) => a.minute - b.minute),
  }));
}

/** Red cards (straight or second-yellow) for a side, in minute order. */
function redCards(
  events: MatchKeyEvent[],
  side: "home" | "away",
): { player_name: string; minute: number; phase: MatchKeyEvent["phase"] }[] {
  return events
    .filter((e) => e.event_type === "Card" && e.card_type === "Red" && e.side === side)
    .map((e) => ({ player_name: e.player_name, minute: e.minute, phase: e.phase }))
    .sort((a, b) => a.minute - b.minute);
}

/** One scorer/red-card row, mirrored across the score line by side. */
function EventRow({
  side,
  name,
  detail,
  glyph,
  isOwnGoal,
}: {
  side: "home" | "away";
  name: string;
  detail: string;
  glyph: React.ReactNode;
  isOwnGoal?: boolean;
}) {
  const nameEl = (
    <span className="text-[11px] font-semibold text-text-primary/85 truncate">
      {name}
      {isOwnGoal && <span className="ml-0.5 font-medium text-text-primary/40">(OG)</span>}
    </span>
  );
  const detailEl = (
    <span className="shrink-0 font-mono text-[10px] font-bold tabular-nums text-text-primary/55">
      {detail}
    </span>
  );
  return (
    <div className="flex max-w-full items-center gap-1.5">
      {side === "home" ? (
        <>
          {detailEl}
          {nameEl}
          {glyph}
        </>
      ) : (
        <>
          {glyph}
          {nameEl}
          {detailEl}
        </>
      )}
    </div>
  );
}

const BALL_GLYPH = (
  <span className="inline-block h-[5px] w-[5px] shrink-0 rounded-full bg-text-primary/55" />
);
const RED_GLYPH = (
  <span className="inline-block h-[9px] w-[6.5px] shrink-0 rounded-[1.5px] bg-result-loss" />
);

/**
 * Match page header. Shows both teams (badge + clickable name) once known, or
 * the slot labels for knockouts that haven't resolved ("Winner Group A").
 * Scoreline when finished, otherwise "vs" with the local kickoff time below.
 */
function TeamSide({
  team,
  label,
}: {
  team: WcMatchTeam | null;
  label: string | null;
}) {
  const name = team?.country_name ?? label ?? "TBD";
  const inner = (
    <>
      {team?.badge_url ? (
        <Image
          src={team.badge_url}
          alt=""
          width={56}
          height={56}
          className="object-contain w-12 h-12 md:w-14 md:h-14"
        />
      ) : (
        <span className="w-12 h-12 md:w-14 md:h-14 rounded-full bg-text-primary/[0.06] flex items-center justify-center text-text-primary/30 text-lg font-black">
          ?
        </span>
      )}
      <span className="text-[13px] md:text-[15px] font-semibold text-text-primary/90 text-center leading-tight">
        {name}
      </span>
    </>
  );

  const cls = "flex flex-col items-center gap-2.5 min-w-0";
  return team ? (
    <Link href={wcTeamHref(team.normalized_name)} className={`${cls} hover:opacity-80 transition-opacity`}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

export function WcMatchHeader({
  match,
  keyEvents = [],
  outcome = null,
}: {
  match: WcMatchDetail;
  keyEvents?: MatchKeyEvent[];
  outcome?: WcMatchOutcome | null;
}) {
  const finished = match.status === "finished";
  const live = match.status === "live";

  // Knockout extra time / penalty shootout. penaltyHome/Away present → decided
  // on penalties; show the tally + winner under the (level) scoreline.
  const ph = outcome?.penaltyHome ?? null;
  const pa = outcome?.penaltyAway ?? null;
  const hasPens = ph != null && pa != null;
  const penWinner = hasPens
    ? ph! > pa!
      ? match.home?.country_name ?? match.home_slot_label ?? "Home"
      : match.away?.country_name ?? match.away_slot_label ?? "Away"
    : null;
  const penHi = hasPens ? Math.max(ph!, pa!) : 0;
  const penLo = hasPens ? Math.min(ph!, pa!) : 0;

  const homeGoals = groupGoals(keyEvents, "home");
  const awayGoals = groupGoals(keyEvents, "away");
  const homeReds = redCards(keyEvents, "home");
  const awayReds = redCards(keyEvents, "away");
  const hasEvents =
    homeGoals.length > 0 || awayGoals.length > 0 || homeReds.length > 0 || awayReds.length > 0;

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.08] bg-text-primary/[0.02] p-5 md:p-6">
      {/* Stage + group */}
      <div className="flex items-center justify-center gap-2 mb-5">
        <span className="font-mono text-[11px] uppercase tracking-[2px] text-text-primary/40">
          {match.stage}
        </span>
        {match.group_label && (
          <Link
            href={wcGroupHref(match.group_label)}
            className="font-mono text-[11px] uppercase tracking-wide px-2 py-0.5 rounded-md text-text-primary/55 bg-text-primary/[0.05] hover:text-text-primary/80 transition-colors"
          >
            Group {match.group_label}
          </Link>
        )}
        {live && (
          <span className="font-mono text-[11px] uppercase tracking-wide px-2 py-0.5 rounded-md text-result-loss bg-result-loss/10">
            Live
          </span>
        )}
      </div>

      {/* Teams + score/vs */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 md:gap-5">
        <TeamSide team={match.home} label={match.home_slot_label} />

        <div className="shrink-0 text-center px-1">
          {finished || live ? (
            <div className="font-mono text-[30px] md:text-[40px] font-black text-text-primary tabular-nums leading-none">
              {match.home_score ?? 0}
              <span className="text-text-primary/30 px-1.5">-</span>
              {match.away_score ?? 0}
            </div>
          ) : (
            <span className="font-mono text-[16px] font-bold uppercase tracking-wider text-text-primary/30">
              vs
            </span>
          )}
          {/* No separate AET line here — the "Full time" label below already
              swaps to "AET" for these matches, so one indicator is enough. */}
        </div>

        <TeamSide team={match.away} label={match.away_slot_label} />
      </div>

      {/* Penalty shootout result, beneath the level scoreline */}
      {hasPens && penWinner && (
        <div className="mt-2.5 flex items-center justify-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-[2px] text-text-primary/35">
            Penalties
          </span>
          <span className="text-text-primary/20">·</span>
          <span className="text-[13px] font-semibold text-text-primary/85">
            {penWinner} win {penHi}–{penLo}
          </span>
        </div>
      )}

      {/* Goalscorers + red cards — beneath the scoreline, mirrored across it */}
      {hasEvents && (
        <div className="mt-4 flex items-start justify-center gap-3">
          <div className="flex flex-1 flex-col items-end gap-[3px] min-w-0">
            {homeGoals.map((g, i) => (
              <EventRow
                key={`hg-${i}`}
                side="home"
                name={surname(g.player_name)}
                isOwnGoal={g.is_own_goal}
                detail={g.minutes.map((m) => fmtMinute(m.minute, m.phase)).join(", ")}
                glyph={BALL_GLYPH}
              />
            ))}
            {homeReds.map((r, i) => (
              <EventRow
                key={`hr-${i}`}
                side="home"
                name={surname(r.player_name)}
                detail={fmtMinute(r.minute, r.phase)}
                glyph={RED_GLYPH}
              />
            ))}
          </div>

          <div className="w-[68px] shrink-0" />

          <div className="flex flex-1 flex-col items-start gap-[3px] min-w-0">
            {awayGoals.map((g, i) => (
              <EventRow
                key={`ag-${i}`}
                side="away"
                name={surname(g.player_name)}
                isOwnGoal={g.is_own_goal}
                detail={g.minutes.map((m) => fmtMinute(m.minute, m.phase)).join(", ")}
                glyph={BALL_GLYPH}
              />
            ))}
            {awayReds.map((r, i) => (
              <EventRow
                key={`ar-${i}`}
                side="away"
                name={surname(r.player_name)}
                detail={fmtMinute(r.minute, r.phase)}
                glyph={RED_GLYPH}
              />
            ))}
          </div>
        </div>
      )}

      {/* Kickoff + venue */}
      <div className="mt-5 flex flex-col items-center gap-1 text-center">
        {finished ? (
          <span className="font-mono text-[12px] uppercase tracking-wide text-text-primary/40">
            {outcome?.aet ? "AET" : "Full time"}
          </span>
        ) : (
          <KickoffTime
            iso={match.kickoff_utc}
            className="font-mono text-[13px] text-text-primary/55"
          />
        )}
        {match.stadium && (
          <span className="text-[12px] text-text-primary/35">{match.stadium}</span>
        )}
      </div>
    </div>
  );
}
