import Link from "next/link";
import type { StandingsRow, FormTableRow, TeamFormationData, TeamSquadPlayer } from "@/types/team";
import { FormationPitch } from "@/components/team/formation-pitch";

/* ═══════════════════════════════════════════════════════════
   MATCH PREVIEW — shown for upcoming (unplayed) fixtures
   ═══════════════════════════════════════════════════════════ */

interface Props {
  homeStanding: StandingsRow | null;
  awayStanding: StandingsRow | null;
  homeForm: FormTableRow | null;
  awayForm: FormTableRow | null;
  homeFormation: TeamFormationData | null;
  awayFormation: TeamFormationData | null;
  homeSquad: TeamSquadPlayer[];
  awaySquad: TeamSquadPlayer[];
  homeColour: string;
  awayColour: string;
  homeTeam: string;
  awayTeam: string;
  homeBadge: string | null;
  awayBadge: string | null;
}

/* ── Form tiles (W/D/L) ── */
function FormTiles({ form }: { form: string }) {
  return (
    <div className="flex gap-1">
      {form.split("").map((ch, i) => {
        const bg =
          ch === "W"
            ? "rgba(74,222,128,0.7)"
            : ch === "D"
              ? "rgba(255,255,255,0.25)"
              : "rgba(248,113,113,0.65)";
        return (
          <span
            key={i}
            className="w-[18px] h-[18px] rounded-[4px] flex items-center justify-center text-[9px] font-black text-white/90"
            style={{ background: bg }}
          >
            {ch}
          </span>
        );
      })}
    </div>
  );
}

/* ── Side-by-side stat row ── */
function ComparisonRow({
  label,
  homeVal,
  awayVal,
  homeHighlight,
  awayHighlight,
}: {
  label: string;
  homeVal: string | number;
  awayVal: string | number;
  homeHighlight?: boolean;
  awayHighlight?: boolean;
}) {
  return (
    <div className="flex items-center py-1.5">
      <span
        className={`flex-1 text-right font-mono text-[13px] font-bold tabular-nums ${
          homeHighlight ? "text-white/80" : "text-white/45"
        }`}
      >
        {homeVal}
      </span>
      <span className="w-[100px] text-center text-[9px] uppercase tracking-[1.5px] text-white/20 font-semibold">
        {label}
      </span>
      <span
        className={`flex-1 text-left font-mono text-[13px] font-bold tabular-nums ${
          awayHighlight ? "text-white/80" : "text-white/45"
        }`}
      >
        {awayVal}
      </span>
    </div>
  );
}

/* ── Player to watch card ── */
function PlayerCard({
  player,
  stat,
  statLabel,
  teamColour,
}: {
  player: TeamSquadPlayer;
  stat: number;
  statLabel: string;
  teamColour: string;
}) {
  const href = player.normalized_name
    ? `/player/${player.normalized_name.replace(/ /g, "-")}`
    : null;

  const inner = (
    <div className="flex items-center gap-2.5">
      <div
        className="w-10 h-10 rounded-full overflow-hidden border border-white/[0.06] shrink-0"
        style={{ backgroundColor: `${teamColour}15` }}
      >
        {player.cutout_url || player.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={player.cutout_url ?? player.photo_url!}
            alt={player.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <span
            className="flex items-center justify-center w-full h-full font-mono text-sm font-bold"
            style={{ color: `${teamColour}60` }}
          >
            {player.name.charAt(0)}
          </span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[12px] font-bold text-white/70 truncate">{player.name}</p>
        <p className="text-[10px] text-white/25">{player.position ?? "Player"}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-[16px] font-black text-white/80 tabular-nums">{stat}</p>
        <p className="text-[8px] uppercase tracking-wider text-white/20 font-semibold">{statLabel}</p>
      </div>
    </div>
  );

  return href ? (
    <Link href={href} className="block hover:bg-white/[0.02] transition-colors rounded-xl px-3 py-2.5">
      {inner}
    </Link>
  ) : (
    <div className="px-3 py-2.5">{inner}</div>
  );
}

/* ═══════════════════════════════════════════════════════════
   MAIN COMPONENT
   ═══════════════════════════════════════════════════════════ */
export function MatchPreview({
  homeStanding,
  awayStanding,
  homeForm,
  awayForm,
  homeFormation,
  awayFormation,
  homeSquad,
  awaySquad,
  homeColour,
  awayColour,
  homeTeam,
  awayTeam,
  homeBadge,
  awayBadge,
}: Props) {
  /* ── Derive top players per team ── */
  const homeTopScorer = [...homeSquad].sort((a, b) => b.goals - a.goals)[0] ?? null;
  const awayTopScorer = [...awaySquad].sort((a, b) => b.goals - a.goals)[0] ?? null;
  const homeTopAssister = [...homeSquad].sort((a, b) => b.assists - a.assists)[0] ?? null;
  const awayTopAssister = [...awaySquad].sort((a, b) => b.assists - a.assists)[0] ?? null;

  const hasStandings = homeStanding && awayStanding;
  const hasForm = homeForm && awayForm;
  const hasFormation = homeFormation || awayFormation;
  const hasPlayers =
    (homeTopScorer && homeTopScorer.goals > 0) ||
    (awayTopScorer && awayTopScorer.goals > 0);

  return (
    <div className="space-y-5">
      {/* ─── Section: Form ─── */}
      {hasForm && (
        <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden relative">
          <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-white/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
          <div className="px-4 pt-4 pb-3 relative">
            <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/[0.13] mb-3">
              Recent Form
            </p>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {homeBadge && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={homeBadge} alt="" className="w-5 h-5 object-contain shrink-0" />
                )}
                <FormTiles form={homeForm!.form} />
              </div>
              <div className="flex items-center gap-2.5">
                <FormTiles form={awayForm!.form} />
                {awayBadge && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={awayBadge} alt="" className="w-5 h-5 object-contain shrink-0" />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── Section: Season Comparison ─── */}
      {hasStandings && (
        <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden relative">
          <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-white/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
          <div className="px-4 pt-4 pb-3 relative">
            <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/[0.13] mb-2">
              Season Comparison
            </p>

            {/* Team headers */}
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                {homeBadge && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={homeBadge} alt="" className="w-5 h-5 object-contain" />
                )}
                <span className="text-[11px] font-bold text-white/50">{homeTeam}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-white/50">{awayTeam}</span>
                {awayBadge && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={awayBadge} alt="" className="w-5 h-5 object-contain" />
                )}
              </div>
            </div>

            <div className="border-t border-white/[0.04] pt-1">
              <ComparisonRow
                label="Position"
                homeVal={homeStanding!.position}
                awayVal={awayStanding!.position}
                homeHighlight={homeStanding!.position < awayStanding!.position}
                awayHighlight={awayStanding!.position < homeStanding!.position}
              />
              <ComparisonRow
                label="Points"
                homeVal={homeStanding!.points}
                awayVal={awayStanding!.points}
                homeHighlight={homeStanding!.points > awayStanding!.points}
                awayHighlight={awayStanding!.points > homeStanding!.points}
              />
              <ComparisonRow
                label="Won"
                homeVal={homeStanding!.won}
                awayVal={awayStanding!.won}
                homeHighlight={homeStanding!.won > awayStanding!.won}
                awayHighlight={awayStanding!.won > homeStanding!.won}
              />
              <ComparisonRow
                label="Goals For"
                homeVal={homeStanding!.gf}
                awayVal={awayStanding!.gf}
                homeHighlight={homeStanding!.gf > awayStanding!.gf}
                awayHighlight={awayStanding!.gf > homeStanding!.gf}
              />
              <ComparisonRow
                label="Goals Agst"
                homeVal={homeStanding!.ga}
                awayVal={awayStanding!.ga}
                homeHighlight={homeStanding!.ga < awayStanding!.ga}
                awayHighlight={awayStanding!.ga < homeStanding!.ga}
              />
              <ComparisonRow
                label="Goal Diff"
                homeVal={homeStanding!.gd > 0 ? `+${homeStanding!.gd}` : homeStanding!.gd}
                awayVal={awayStanding!.gd > 0 ? `+${awayStanding!.gd}` : awayStanding!.gd}
                homeHighlight={homeStanding!.gd > awayStanding!.gd}
                awayHighlight={awayStanding!.gd > homeStanding!.gd}
              />
            </div>
          </div>
        </div>
      )}

      {/* ─── Section: Last Played XI ─── */}
      {hasFormation && (
        <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden relative">
          <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-white/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
          <div className="px-4 pt-4 pb-4 relative">
            <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/[0.13] mb-3">
              Expected Lineups
            </p>
            <p className="text-[10px] text-white/20 -mt-1.5 mb-4">
              Based on each team&apos;s most recent starting XI
            </p>

            <div className="space-y-5">
              {/* Home team formation */}
              {homeFormation && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    {homeBadge && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={homeBadge} alt="" className="w-5 h-5 object-contain" />
                    )}
                    <span className="text-[12px] font-bold text-white/60">{homeTeam}</span>
                    <span className="font-mono text-[10px] text-white/25">{homeFormation.formation}</span>
                  </div>
                  <FormationPitch
                    formation={homeFormation.formation}
                    players={homeFormation.players}
                    teamColour={homeColour}
                  />
                </div>
              )}

              {/* Away team formation */}
              {awayFormation && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    {awayBadge && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={awayBadge} alt="" className="w-5 h-5 object-contain" />
                    )}
                    <span className="text-[12px] font-bold text-white/60">{awayTeam}</span>
                    <span className="font-mono text-[10px] text-white/25">{awayFormation.formation}</span>
                  </div>
                  <FormationPitch
                    formation={awayFormation.formation}
                    players={awayFormation.players}
                    teamColour={awayColour}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── Section: Players to Watch ─── */}
      {hasPlayers && (
        <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden relative">
          <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-white/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />
          <div className="px-4 pt-4 pb-2 relative">
            <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/[0.13] mb-3">
              Players to Watch
            </p>

            <div className="space-y-0.5">
              {/* Home top scorer */}
              {homeTopScorer && homeTopScorer.goals > 0 && (
                <div className="flex items-center gap-2">
                  <div
                    className="w-1 h-8 rounded-full shrink-0"
                    style={{ background: `${homeColour}60` }}
                  />
                  <div className="flex-1">
                    <PlayerCard
                      player={homeTopScorer}
                      stat={homeTopScorer.goals}
                      statLabel="Goals"
                      teamColour={homeColour}
                    />
                  </div>
                </div>
              )}

              {/* Away top scorer */}
              {awayTopScorer && awayTopScorer.goals > 0 && (
                <div className="flex items-center gap-2">
                  <div
                    className="w-1 h-8 rounded-full shrink-0"
                    style={{ background: `${awayColour}60` }}
                  />
                  <div className="flex-1">
                    <PlayerCard
                      player={awayTopScorer}
                      stat={awayTopScorer.goals}
                      statLabel="Goals"
                      teamColour={awayColour}
                    />
                  </div>
                </div>
              )}

              {/* Home top assister (only if different from scorer) */}
              {homeTopAssister &&
                homeTopAssister.assists > 0 &&
                homeTopAssister.lens_player_id !== homeTopScorer?.lens_player_id && (
                  <div className="flex items-center gap-2">
                    <div
                      className="w-1 h-8 rounded-full shrink-0"
                      style={{ background: `${homeColour}40` }}
                    />
                    <div className="flex-1">
                      <PlayerCard
                        player={homeTopAssister}
                        stat={homeTopAssister.assists}
                        statLabel="Assists"
                        teamColour={homeColour}
                      />
                    </div>
                  </div>
                )}

              {/* Away top assister (only if different from scorer) */}
              {awayTopAssister &&
                awayTopAssister.assists > 0 &&
                awayTopAssister.lens_player_id !== awayTopScorer?.lens_player_id && (
                  <div className="flex items-center gap-2">
                    <div
                      className="w-1 h-8 rounded-full shrink-0"
                      style={{ background: `${awayColour}40` }}
                    />
                    <div className="flex-1">
                      <PlayerCard
                        player={awayTopAssister}
                        stat={awayTopAssister.assists}
                        statLabel="Assists"
                        teamColour={awayColour}
                      />
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
