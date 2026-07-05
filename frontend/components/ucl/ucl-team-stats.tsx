import type { UclMatchShell, UclTeam, UclTeamStats } from "@/types/ucl";
import { pickTeamColours } from "@/lib/utils/ucl-colours";

/**
 * Team stats panel — head-to-head bars for the metrics BSD ships
 * that aren't already shown elsewhere on the page (xG, possession,
 * shots, big chances, dangerous attack, pass accuracy, ground/aerial
 * duels, long balls). Uses team primary colours for the fills.
 */

interface Props { match: UclMatchShell; homeTeam: UclTeam; awayTeam: UclTeam; }

interface Row {
  label: string;
  home: number;
  away: number;
  /** Format helper for the number labels next to each bar. */
  format?: (n: number) => string;
  /** True for "lower is better" stats — we flip the winner colour. */
  invert?: boolean;
}

function ratioPct(s: UclTeamStats | null | undefined, key: keyof UclTeamStats): number {
  const v = s?.[key];
  if (v && typeof v === "object" && "pct" in v) return Number((v as { pct: number }).pct) || 0;
  return 0;
}

function num(s: UclTeamStats | null | undefined, key: keyof UclTeamStats): number {
  const v = s?.[key];
  if (typeof v === "number") return v;
  return 0;
}

export function UclTeamStats({ match, homeTeam, awayTeam }: Props) {
  const h = match.team_stats_home;
  const a = match.team_stats_away;
  if (!h && !a) return null;

  const rows: Row[] = [
    { label: "Expected goals", home: h?.xg?.actual ?? num(h, "expected_goals"), away: a?.xg?.actual ?? num(a, "expected_goals"), format: (n: number) => n.toFixed(2) },
    { label: "Possession",     home: num(h, "ball_possession"), away: num(a, "ball_possession"), format: (n: number) => `${Math.round(n)}%` },
    { label: "Total shots",    home: num(h, "total_shots"),     away: num(a, "total_shots") },
    { label: "Shots on target",home: num(h, "shots_on_target"), away: num(a, "shots_on_target") },
    { label: "Big chances",    home: num(h, "big_chances"),     away: num(a, "big_chances") },
    { label: "Dangerous attacks", home: num(h, "dangerous_attack"), away: num(a, "dangerous_attack") },
    { label: "Pass accuracy",  home: num(h, "pass_accuracy_pct"), away: num(a, "pass_accuracy_pct"), format: (n: number) => `${n.toFixed(1)}%` },
    { label: "Dribbles won",   home: ratioPct(h, "dribbles"),    away: ratioPct(a, "dribbles"), format: (n: number) => `${Math.round(n)}%` },
    { label: "Aerial duels",   home: ratioPct(h, "aerial_duels"),away: ratioPct(a, "aerial_duels"), format: (n: number) => `${Math.round(n)}%` },
    { label: "Ground duels",   home: ratioPct(h, "ground_duels"),away: ratioPct(a, "ground_duels"), format: (n: number) => `${Math.round(n)}%` },
    { label: "Corner kicks",   home: num(h, "corner_kicks"),     away: num(a, "corner_kicks") },
    { label: "Fouls",          home: num(h, "fouls"),            away: num(a, "fouls"), invert: true },
  ].filter((r) => r.home || r.away);

  const { home: hc, away: ac } = pickTeamColours(homeTeam, awayTeam);

  return (
    <div className="rounded-xl bg-text-primary/[0.04] backdrop-blur-md ring-1 ring-text-primary/10 overflow-hidden">
      <div className="border-b border-text-primary/10 px-4 py-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-text-primary/60">Team stats</h3>
      </div>
      <ul className="divide-y divide-text-primary/5">
        {rows.map((r) => (
          <Bar key={r.label} row={r} hc={hc} ac={ac} />
        ))}
      </ul>
    </div>
  );
}

function Bar({ row, hc, ac }: { row: Row; hc: string; ac: string }) {
  const total = (row.home || 0) + (row.away || 0);
  const fmt = row.format ?? ((n: number) => String(Math.round(n)));
  const homePct = total > 0 ? Math.max(2, (row.home / total) * 100) : 50;
  const awayPct = total > 0 ? Math.max(2, (row.away / total) * 100) : 50;
  return (
    <li className="px-4 py-2.5">
      <div className="grid grid-cols-[3rem_1fr_3rem] items-center gap-2 text-[11px] tabular-nums text-text-primary/85 sm:grid-cols-[3.5rem_1fr_3.5rem]">
        <span className="text-right font-mono">{fmt(row.home)}</span>
        {/* Inner 3-col grid pins the label to a fixed width so bar
            lengths don't expand or contract with label text. */}
        <div className="grid grid-cols-[1fr_9rem_1fr] items-center gap-2 text-[10px] uppercase tracking-[0.15em] text-text-primary/55 sm:grid-cols-[1fr_10rem_1fr]">
          <div className="flex h-1.5 justify-end overflow-hidden rounded-l bg-text-primary/5">
            <div className="h-full transition-all" style={{ width: `${homePct}%`, backgroundColor: hc }} />
          </div>
          <span className="text-center">{row.label}</span>
          <div className="flex h-1.5 overflow-hidden rounded-r bg-text-primary/5">
            <div className="h-full transition-all" style={{ width: `${awayPct}%`, backgroundColor: ac }} />
          </div>
        </div>
        <span className="text-left font-mono">{fmt(row.away)}</span>
      </div>
    </li>
  );
}
