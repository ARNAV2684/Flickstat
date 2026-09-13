import Image from "next/image";
import type { TeamProfile, StandingsRow } from "@/types/team";

/** "1st", "2nd", "3rd", "4th" ... */
function ordinal(n: number): string {
  const rem = n % 100;
  if (rem >= 11 && rem <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** Signed goal difference — "+24", "-7", "0" */
function formatGD(gf: number, ga: number): string {
  const gd = gf - ga;
  if (gd > 0) return `+${gd}`;
  return String(gd);
}

interface Props {
  team: TeamProfile;
  /**
   * This club's row in the standings for the season the page is showing.
   *
   * The record used to come off `team`, which get_team_by_slug computes with
   * no competition or season filter at all: it sums every finished match the
   * club has ever played and ranks it against every club in the database. So
   * Manchester City's header read "25W 9D 6L" (two seasons added together)
   * and Real Madrid was "24th" — a position that does not exist in a
   * twenty-team league, because the ranking pool was both leagues at once.
   *
   * get_league_standings is already scoped, and the standings tab on this
   * same page was reading the correct table while the header above it
   * disagreed. Passing that row keeps the two in step by construction.
   */
  standing?: StandingsRow;
  /** Season the page is scoped to, e.g. "2026/27". Was hardcoded "2025/26". */
  seasonLabel?: string;
  /**
   * Competition for the SELECTED season — not the club's current league.
   *
   * This line used to read `team.league`, which records where a club plays
   * now and has no season attached. On a relegated club's page that pairs
   * the wrong two facts: Burnley's only season here is 2025/26, when they
   * were in the Premier League, but `team.league` now says Championship —
   * so the header would have read "Championship · 2025/26" about a
   * Premier League season. The season switcher already knows which
   * competition each season was, so ask it.
   */
  competitionName?: string;
}

export function TeamHeader({
  team,
  standing,
  seasonLabel = "2025/26",
  competitionName,
}: Props) {
  const colour = team.colour_primary ?? "#ffffff";

  /* ─── Stats strip ───
   * Order: Position first, then Wins, Draws, Losses, then Goal Difference.
   * Labels are the full words, not single letters.
   *
   * Falls back to the unscoped `team` figures only when this club has no
   * standings row for the selected season — better a stale number than a
   * blank strip, and every club in a league we cover has one.
   */
  const stats: { value: string; label: string; accent?: boolean }[] = [
    {
      value: ordinal(standing?.position ?? team.league_position),
      label: "Position",
      accent: true,
    },
    { value: String(standing?.won ?? team.wins), label: "Wins" },
    { value: String(standing?.drawn ?? team.draws), label: "Draws" },
    { value: String(standing?.lost ?? team.losses), label: "Losses" },
    {
      value: standing
        ? formatGD(standing.gf, standing.ga)
        : formatGD(team.goals_for, team.goals_against),
      label: "Goal Diff",
    },
  ];

  return (
    <div
      className="relative rounded-[var(--radius-card)] overflow-hidden p-5 pb-5"
      style={{
        border: `1px solid ${colour}28`,
        boxShadow: `inset 0 1px 0 rgba(var(--fs-ink-rgb),0.06), 0 4px 32px ${colour}20, 0 0 60px ${colour}10`,
      }}
    >
      {/* ─── Layer 1: Solid team-colour base ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: colour }}
      />

      {/* ─── Layer 2: Dark glass overlay —
           lighter on the left (badge side, colour shows through)
           heavier on the right (text/stats side, stays readable) ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `linear-gradient(110deg,
            rgba(10,10,15,0.40) 0%,
            rgba(10,10,15,0.72) 28%,
            rgba(10,10,15,0.88) 55%,
            rgba(10,10,15,0.93) 100%
          )`,
        }}
      />

      {/* ─── Layer 3: Frost sheen — the "glass texture" ─── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 60% 80% at 18% 0%, rgba(var(--fs-ink-rgb),0.10) 0%, transparent 55%),
            linear-gradient(180deg, rgba(var(--fs-ink-rgb),0.06) 0%, rgba(var(--fs-ink-rgb),0.01) 30%, transparent 60%)
          `,
        }}
      />

      {/* ─── Layer 4: Subtle grain for frosted feel ─── */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.04] mix-blend-overlay"
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
        }}
      />

      {/* ─── Layer 5: Bottom team colour glow line ─── */}
      <div
        className="absolute bottom-0 left-0 right-0 h-px pointer-events-none"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${colour}80 50%, transparent 100%)`,
        }}
      />

      {/* ═══ CONTENT ═══ */}
      <div className="relative">
        {/* Badge + Team name */}
        <div className="flex items-center gap-3">
          {team.badge_url ? (
            <Image
              src={team.badge_url}
              alt={team.name}
              width={52}
              height={52}
              className="w-[52px] h-[52px] shrink-0 object-contain"
              style={{ filter: `drop-shadow(0 0 12px ${colour}50)` }}
            />
          ) : (
            <div
              className="w-[52px] h-[52px] shrink-0 rounded-full bg-white/[0.04] border-2 flex items-center justify-center text-white/40 text-xl font-bold"
              style={{
                borderColor: `${colour}50`,
                boxShadow: `0 0 20px ${colour}30`,
              }}
            >
              {team.name.charAt(0)}
            </div>
          )}

          {/* This card's own dark glass overlay (Layer 2) always stays dark
              regardless of site theme, so its text stays literal white. */}
          <h1 className="text-2xl font-bold text-white whitespace-pre-line leading-tight">
            {team.name}
          </h1>
        </div>

        {/* Meta line */}
        <p className="text-white/60 text-sm mt-2">
          {competitionName ?? team.league ?? "League"}
          {` \u00B7 ${seasonLabel}`}
        </p>

        {/* Quick stats strip — position first, glass pills */}
        <div className="flex items-center gap-2 mt-4">
          {stats.map((s) => (
            <div
              key={s.label}
              className="flex-1 rounded-xl px-2 py-2 text-center relative overflow-hidden"
              style={
                s.accent
                  ? {
                      background: `${colour}1f`,
                      border: `1px solid ${colour}38`,
                      boxShadow: `inset 0 1px 0 rgba(var(--fs-ink-rgb),0.06), 0 0 18px ${colour}20`,
                    }
                  : {
                      background: "rgba(var(--fs-ink-rgb),0.035)",
                      border: "1px solid rgba(var(--fs-ink-rgb),0.06)",
                      boxShadow: "inset 0 1px 0 rgba(var(--fs-ink-rgb),0.04)",
                    }
              }
            >
              <p
                className="text-[15px] tabular-nums font-mono font-bold"
                style={
                  s.accent
                    ? {
                        color: colour,
                        textShadow: `0 0 12px ${colour}60`,
                      }
                    : { color: "#e8e8e8" }
                }
              >
                {s.value}
              </p>
              <p className="text-[8px] uppercase tracking-wide text-white/45 mt-0.5 font-semibold whitespace-nowrap">
                {s.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
