"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { LineupMoment, LineupPlayer, LineupSide, MatchLineups as MatchLineupsData } from "@/types/match";
import { minuteLabel } from "@/lib/utils/match-minute";
import sizing from "./lineup-labels.module.css";

// These badges sit on a 30px player photo. Keep their type inside the marker.
const MARKER_TYPE = { fontSize: 8, lineHeight: 1 };

/* The club match page's Lineups card: both starting XIs on one pitch, badged
   with goals, cards and substitutions, a detail strip for the player you
   point at, and each side's substitutions underneath.

   Wide (the card's @xl container width) the pitch lies landscape, home
   attacking right. On a phone it stands portrait, home at the bottom
   attacking up. Both layouts are rendered from the same positions through
   CSS variables, so the switch is pure CSS. Data: get_match_lineups (0164). */

const ink = (a: number) => `rgba(var(--fs-ink-rgb),${a})`;
const YELLOW = "#F5C542";
const RED = "#E5484D";
const GREEN = "#3DBE74";

interface Side {
  name: string;
  short: string;
  badge: string | null;
  /** Clash-resolved and lifted for legibility. */
  colour: string;
}

interface Props {
  lineups: MatchLineupsData;
  home: Side;
  away: Side;
  score: { home: number; away: number };
  matchweek: number | null;
  /** Open with one player picked (the viz API's embeds, lib/viz): a starter,
   *  or a substitute who came on. The site never passes it. */
  initialPick?: { side: SideKey; playerId: string } | null;
}

type SideKey = "home" | "away";

/** What the detail strip shows: a player on the pitch, or a substitute
 *  (lit on the pitch through the player he replaced). */
interface Active {
  side: SideKey;
  id: string;
  sub?: LineupPlayer;
}

/* ── Formation layout ─────────────────────────────────────────────────── */

const LAYER: Record<string, number> = {
  GK: 0, DL: 1, DC: 1, DR: 1, DML: 2, DMC: 2, DMR: 2, ML: 3, MC: 3, MR: 3,
  AML: 4, AMC: 4, AMR: 4, FWL: 5, FW: 5, FWR: 5,
};
const layerOf = (p: LineupPlayer) => LAYER[p.position] ?? 3;
/** -1 left, 0 centre, 1 right, from the team's own point of view. */
const flankOf = (p: LineupPlayer) => (/L$/.test(p.position) && p.position !== "GK" ? -1 : /R$/.test(p.position) ? 1 : 0);

/** Starters in formation lines, keeper first, each line left to right.
 *  The formation string ("4-2-3-1") sets how many go in each line; the
 *  positions set who. Central players sharing a line sit deepest in the
 *  middle, so a holding midfielder anchors a midfield three. */
function formationLines(side: LineupSide): LineupPlayer[][] {
  const starters = side.players.filter((p) => p.is_starter);
  const keepers = starters.filter((p) => p.position === "GK");
  const outfield = starters
    .filter((p) => p.position !== "GK")
    .sort((a, b) => layerOf(a) - layerOf(b) || flankOf(a) - flankOf(b));
  const counts = (side.formation ?? "").split("-").map(Number);
  const valid = counts.length > 1 && counts.every((n) => n > 0) && counts.reduce((s, n) => s + n, 0) === outfield.length;

  const lines: LineupPlayer[][] = [];
  if (valid) {
    let at = 0;
    for (const n of counts) {
      lines.push(outfield.slice(at, at + n));
      at += n;
    }
  } else {
    for (const p of outfield) {
      const last = lines[lines.length - 1];
      if (last && layerOf(last[0]) === layerOf(p)) last.push(p);
      else lines.push([p]);
    }
  }

  const ordered = lines.map((line) => {
    const left = line.filter((p) => flankOf(p) < 0);
    const right = line.filter((p) => flankOf(p) > 0);
    const centre: LineupPlayer[] = [];
    // Deepest first, alternating out from the middle.
    [...line.filter((p) => flankOf(p) === 0)]
      .sort((a, b) => layerOf(a) - layerOf(b))
      .forEach((p, i) => (i % 2 === 0 ? centre.push(p) : centre.unshift(p)));
    return [...left, ...centre, ...right];
  });
  return [keepers, ...ordered].filter((l) => l.length > 0);
}

interface Placed {
  p: LineupPlayer;
  side: SideKey;
  /** Landscape (wide) and portrait (phone) positions, in % of the pitch. */
  lx: number;
  ly: number;
  px: number;
  py: number;
  /** Pitch label: surname, with an initial when two starters share it. */
  label: string;
}

function place(side: LineupSide, key: SideKey): Placed[] {
  const lines = formationLines(side);
  const surnames = lines.flat().map((p) => pitchName(p.name));
  const label = (p: LineupPlayer) => {
    const s = pitchName(p.name);
    const first = p.name.trim().split(/\s+/)[0];
    return surnames.filter((x) => x === s).length > 1 && first !== s ? `${first[0]}. ${s}` : s;
  };
  const outfieldLines = lines.length - 1;
  const out: Placed[] = [];
  lines.forEach((line, li) => {
    // Keeper on the goal line, the outfield lines spread up to halfway.
    const depth = li === 0 ? 0 : outfieldLines <= 1 ? 1 : (li - 1) / (outfieldLines - 1);
    const lxHome = li === 0 ? 5 : 17 + depth * 28;
    const pyHome = li === 0 ? 94 : 81 - depth * 26;
    line.forEach((p, i) => {
      const sp = (i + 0.5) / line.length;
      out.push({
        p,
        side: key,
        lx: key === "home" ? lxHome : 100 - lxHome,
        // Home attacks right, so its left flank is the top of the pitch.
        ly: key === "home" ? 10 + sp * 80 : 90 - sp * 80,
        px: key === "home" ? 8 + sp * 84 : 92 - sp * 84,
        py: key === "home" ? pyHome : 100 - pyHome,
        label: label(p),
      });
    });
  });
  return out;
}

/** Surname for the pitch label: "Gabriel Jesus" is "Jesus", "Pedri" stays. */
function pitchName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts[parts.length - 1];
}

const at = (m: LineupMoment) => minuteLabel(m);

/* ── Card ─────────────────────────────────────────────────────────────── */

export function MatchLineups({ lineups, home, away, score, matchweek, initialPick }: Props) {
  const [hov, setHov] = useState<Active | null>(null);
  // The pick as a click on it makes it: a substitute is lit through the
  // player he replaced, exactly as his row in the subs list does.
  const [sel, setSel] = useState<Active | null>(() => {
    if (!initialPick) return null;
    const squad = initialPick.side === "home" ? lineups.home : lineups.away;
    const p = squad?.players.find((x) => x.player_id_ws === initialPick.playerId);
    if (!p || !squad) return null;
    if (p.sub_on) {
      const replaced = squad.players.find((x) => x.sub_off && x.name === p.sub_on!.for);
      return { side: initialPick.side, id: replaced?.player_id_ws ?? p.player_id_ws, sub: p };
    }
    return { side: initialPick.side, id: p.player_id_ws };
  });
  const act = hov ?? sel;
  const sideOf = (k: SideKey) => (k === "home" ? home : away);

  if (!lineups.home || !lineups.away) return null;
  const squads = { home: lineups.home, away: lineups.away };
  const placed = [...place(squads.home, "home"), ...place(squads.away, "away")];
  const same = (a: Active | null, b: Active) => !!a && a.side === b.side && a.id === b.id && a.sub === b.sub;
  const toggle = (a: Active) => setSel((s) => (same(s, a) ? null : a));

  const activePlayer = act ? squads[act.side].players.find((p) => p.player_id_ws === act.id) : undefined;

  return (
    <div className="@container relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] shadow-[inset_0_1px_0_rgba(var(--fs-ink-rgb),0.05)]">
      {/* ── Title ── */}
      <div className="flex min-w-0 flex-col gap-[5px] border-b border-text-primary/[0.05] px-[18px] pb-3.5 pt-[18px]">
        <span className="truncate text-eyebrow text-text-primary/35">
          <span className="@xl:hidden">{home.short} {score.home}–{score.away} {away.short}</span>
          <span className="hidden @xl:inline">{home.name} {score.home}–{score.away} {away.name}</span>
          {matchweek != null && (
            <>
              {" · "}
              <span className="@xl:hidden">MW {matchweek}</span>
              <span className="hidden @xl:inline">Matchweek {matchweek}</span>
            </>
          )}
        </span>
        <h2 className="text-title-medium text-text-primary/90">Lineups</h2>
        <p className="text-body-small text-text-primary/40">Starting XIs, who scored, who was booked and who came off</p>
      </div>

      {/* ── Teams ── */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 px-3.5 pb-2.5 pt-3 @xl:px-[18px] @xl:pt-3.5">
        <TeamTitle side={home} formation={squads.home.formation} align="start" />
        <span className="text-eyebrow text-text-primary/30">VS</span>
        <TeamTitle side={away} formation={squads.away.formation} align="end" />
      </div>

      {/* ── Pitch ── */}
      <div className="px-2.5 pb-3.5 @xl:px-[18px] @xl:pb-4">
        <div
          className="relative aspect-[640/1050] overflow-hidden rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.025] @xl:aspect-[1050/640] dark:bg-black/30"
          onClick={() => setSel(null)}
        >
          {/* Home's half, washed in its colour. */}
          <div
            className="pointer-events-none absolute inset-0 [--wash-dir:0deg] @xl:[--wash-dir:90deg]"
            style={{ background: `linear-gradient(var(--wash-dir), color-mix(in srgb, ${home.colour} 8%, transparent), transparent 50%)` }}
          />
          <PitchMarkings />
          {placed.map((pl) => {
            const a: Active = { side: pl.side, id: pl.p.player_id_ws };
            const on = !!act && act.side === pl.side && act.id === pl.p.player_id_ws;
            return (
              <PitchPlayer
                key={`${pl.side}-${pl.p.player_id_ws}`}
                placed={pl}
                colour={sideOf(pl.side).colour}
                on={on}
                dim={!!act && !on}
                onEnter={() => setHov(a)}
                onLeave={() => setHov(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  toggle(a);
                }}
              />
            );
          })}
          <span
            className="pointer-events-none absolute left-1/2 top-[4%] hidden -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-eyebrow @xl:block"
            style={{ color: `color-mix(in srgb, ${home.colour} 70%, transparent)` }}
          >
            {home.name} attack →
          </span>
          <span className="pointer-events-none absolute left-1/2 top-[96%] hidden -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-eyebrow text-text-primary/35 @xl:block">
            ← {away.name} attack
          </span>
        </div>

        {/* ── Detail strip ── */}
        <div className="mt-2 flex min-h-[42px] items-center rounded-lg bg-text-primary/[0.03] px-3 py-2 dark:bg-black/30">
          {act && activePlayer ? (
            <PlayerDetail player={act.sub ?? activePlayer} side={sideOf(act.side)} incoming={!!act.sub} />
          ) : (
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-body-small text-text-primary/45">
              <Legend swatch={<span className="h-[9px] w-[9px] rounded-full" style={{ background: ink(1) }} />}>Goal</Legend>
              <Legend swatch={<CardSwatch colour={YELLOW} />}>Yellow card</Legend>
              <Legend swatch={<CardSwatch colour={RED} />}>Red card</Legend>
              <Legend swatch={<Triangle down />}>Subbed off</Legend>
              <span className="whitespace-nowrap text-text-primary/30">
                <span className="@xl:hidden">Tap a player for details</span>
                <span className="hidden @xl:inline">Hover or click a player for details</span>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* ── Substitutions ── */}
      <div className="grid grid-cols-1 gap-[18px] border-t border-text-primary/[0.05] px-2.5 pb-3.5 pt-3.5 @xl:grid-cols-2 @xl:gap-4 @xl:px-[18px] @xl:pb-[18px] @xl:pt-4">
        {(["home", "away"] as const).map((k) => {
          const subs = squads[k].players
            .filter((p) => p.sub_on)
            .sort((a, b) => Number(a.sub_on!.period === "SecondHalf") - Number(b.sub_on!.period === "SecondHalf") || a.sub_on!.minute - b.sub_on!.minute);
          return (
            <div key={k} className="flex min-w-0 flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-eyebrow text-text-primary/35">
                  <span className="@xl:hidden">{sideOf(k).short}</span>
                  <span className="hidden @xl:inline">{sideOf(k).name}</span> substitutions
                </span>
                <span className="text-stat-xs text-text-primary/30">{subs.length} of 5</span>
              </div>
              {subs.length === 0 ? (
                <p className="text-body-small text-text-primary/35">No substitutions</p>
              ) : (
                <div className="flex flex-col gap-1">
                  {subs.map((s) => {
                    const replaced = squads[k].players.find((p) => p.sub_off && p.name === s.sub_on!.for);
                    const a: Active = { side: k, id: replaced?.player_id_ws ?? s.player_id_ws, sub: s };
                    const on = !!act && act.sub === s;
                    return (
                      <SubRow
                        key={s.player_id_ws}
                        sub={s}
                        colour={sideOf(k).colour}
                        on={on}
                        onEnter={() => setHov(a)}
                        onLeave={() => setHov(null)}
                        onClick={() => toggle(a)}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Pieces ───────────────────────────────────────────────────────────── */

function TeamTitle({ side, formation, align }: { side: Side; formation: string | null; align: "start" | "end" }) {
  return (
    <div className={`flex min-w-0 items-center gap-[9px] ${align === "end" ? "flex-row-reverse" : ""}`}>
      {side.badge ? (
        <Image src={side.badge} alt="" width={28} height={28} className="h-7 w-7 shrink-0 object-contain" />
      ) : (
        <span className="h-7 w-7 shrink-0 rounded-full" style={{ background: side.colour }} />
      )}
      <div className={`flex min-w-0 flex-col gap-1 ${align === "end" ? "items-end" : "items-start"}`}>
        <span className="max-w-full truncate text-label-medium text-text-primary">
          <span className="@xl:hidden">{side.short}</span>
          <span className="hidden @xl:inline">{side.name}</span>
        </span>
        {formation && (
          <span className="text-stat-xs" style={{ color: side.colour }}>{formation}</span>
        )}
      </div>
    </div>
  );
}

function PitchMarkings() {
  const stroke = ink(0.08);
  return (
    <>
      <svg viewBox="0 0 1050 640" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 hidden h-full w-full @xl:block" aria-hidden>
        <g fill="none" stroke={stroke} strokeWidth="1.5">
          <rect x="6" y="6" width="1038" height="628" rx="2" />
          <line x1="525" y1="6" x2="525" y2="634" />
          <circle cx="525" cy="320" r="70" />
          <rect x="6" y="158" width="160" height="324" />
          <rect x="6" y="250" width="54" height="140" />
          <rect x="884" y="158" width="160" height="324" />
          <rect x="990" y="250" width="54" height="140" />
        </g>
      </svg>
      <svg viewBox="0 0 640 1050" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full @xl:hidden" aria-hidden>
        <g fill="none" stroke={stroke} strokeWidth="2">
          <rect x="6" y="6" width="628" height="1038" rx="2" />
          <line x1="6" y1="525" x2="634" y2="525" />
          <circle cx="320" cy="525" r="70" />
          <rect x="158" y="6" width="324" height="160" />
          <rect x="250" y="6" width="140" height="54" />
          <rect x="158" y="884" width="324" height="160" />
          <rect x="250" y="990" width="140" height="54" />
        </g>
      </svg>
    </>
  );
}

function PitchPlayer({
  placed, colour, on, dim, onEnter, onLeave, onClick,
}: {
  placed: Placed; colour: string; on: boolean; dim: boolean;
  onEnter: () => void; onLeave: () => void; onClick: (e: React.MouseEvent) => void;
}) {
  const { p } = placed;
  const goals = p.goals.length;
  return (
    <button
      type="button"
      aria-label={`${p.name}${p.shirt != null ? `, number ${p.shirt}` : ""}`}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onClick={onClick}
      className="absolute left-[var(--px)] top-[var(--py)] flex -translate-x-1/2 -translate-y-1/2 cursor-pointer flex-col items-center gap-1 transition-opacity duration-200 @xl:left-[var(--lx)] @xl:top-[var(--ly)] @xl:gap-[5px]"
      style={
        {
          "--lx": `${placed.lx}%`, "--ly": `${placed.ly}%`, "--px": `${placed.px}%`, "--py": `${placed.py}%`,
          opacity: dim ? 0.35 : 1,
          zIndex: on ? 3 : 1,
        } as React.CSSProperties
      }
    >
      <span
        className="relative flex h-[30px] w-[30px] items-center justify-center rounded-full transition-shadow duration-200 @xl:h-9 @xl:w-9"
        style={{
          background: `color-mix(in srgb, ${colour} 28%, var(--color-bg-card))`,
          boxShadow: on ? `0 0 0 2px ${colour}, 0 0 0 6px ${ink(0.14)}` : `0 0 0 2px ${colour}, 0 3px 8px color-mix(in srgb, var(--color-bg-primary) 70%, transparent)`,
        }}
      >
        {p.photo_url ? (
          <Image src={p.photo_url} alt="" width={36} height={36} className="h-full w-full rounded-full object-cover object-top" />
        ) : (
          <span className="text-stat-xs text-text-primary">{p.shirt ?? ""}</span>
        )}
        {goals > 0 && (
          <span className="absolute -left-[7px] -top-[5px] flex h-[15px] min-w-[15px] items-center justify-center rounded-full border-2 border-bg-card bg-greys-50 px-[3px] text-stat-xs text-greys-950" style={MARKER_TYPE}>
            {goals > 1 ? goals : ""}
          </span>
        )}
        {p.own_goals.length > 0 && (
          <span className="absolute -bottom-[5px] -left-[9px] rounded-[4px] border border-bg-card px-[3px] py-px text-eyebrow text-greys-50" style={{ background: RED, ...MARKER_TYPE }}>
            OG
          </span>
        )}
        {(p.red || p.yellow) && (
          <span
            className="absolute -right-[5px] -top-[5px] h-[11px] w-2 rounded-[1.5px] border-[1.5px] border-bg-card"
            style={{ background: p.red ? RED : YELLOW }}
          />
        )}
        {p.sub_off && (
          <span className="absolute -bottom-1.5 -right-5 flex items-center gap-0.5 whitespace-nowrap rounded border border-red-500/50 bg-bg-card px-1 py-0.5 text-stat-xs text-red-400" style={MARKER_TYPE}>
            <Triangle down size={6} />
            {at(p.sub_off)}
          </span>
        )}
      </span>
      <span
        className={`flex max-w-[64px] items-baseline gap-1 whitespace-nowrap text-label-small @xl:max-w-[96px] ${sizing.player}`}
        style={{ color: on ? ink(1) : ink(0.82), textShadow: "0 0 4px var(--color-bg-primary), 0 0 4px var(--color-bg-primary)" }}
      >
        {p.shirt != null && <span className={`text-stat-xs text-text-primary/45 ${sizing.number}`}>{p.shirt}</span>}
        <span className="truncate">{placed.label}</span>
      </span>
    </button>
  );
}

function PlayerDetail({ player, side, incoming }: { player: LineupPlayer; side: Side; incoming: boolean }) {
  const facts: { label: string; swatch: React.ReactNode }[] = [];
  if (player.sub_on) facts.push({ label: `On ${at(player.sub_on)} for ${player.sub_on.for ?? "a teammate"}`, swatch: <Triangle /> });
  for (const g of player.goals) facts.push({ label: `Goal ${at(g)}`, swatch: <span className="h-2 w-2 rounded-full" style={{ background: ink(1) }} /> });
  for (const g of player.own_goals) facts.push({ label: `Own goal ${at(g)}`, swatch: <span className="h-2 w-2 rounded-full" style={{ background: RED }} /> });
  if (player.yellow) facts.push({ label: `Yellow ${at(player.yellow)}`, swatch: <CardSwatch colour={YELLOW} /> });
  if (player.red) facts.push({ label: `${player.red.second_yellow ? "Second yellow" : "Red"} ${at(player.red)}`, swatch: <CardSwatch colour={RED} /> });
  if (player.sub_off) facts.push({ label: `Off ${at(player.sub_off)} for ${player.sub_off.by ?? "a teammate"}`, swatch: <Triangle down /> });
  if (!incoming && !player.sub_off && !player.red) facts.push({ label: "Full match", swatch: <span className="h-1.5 w-1.5 rounded-full" style={{ background: ink(0.35) }} /> });

  const name = player.slug ? (
    <Link href={`/player/${player.slug}`} className="hover:underline" onClick={(e) => e.stopPropagation()}>{player.name}</Link>
  ) : (
    player.name
  );
  return (
    <div className="flex w-full min-w-0 flex-col items-start gap-x-3.5 gap-y-2 @xl:flex-row @xl:items-center">
      <div className="flex min-w-0 flex-none items-center gap-2">
        {side.badge && <Image src={side.badge} alt={side.name} width={16} height={16} className="h-4 w-4 shrink-0 object-contain" />}
        {player.photo_url && (
          <Image
            src={player.photo_url}
            alt=""
            width={24}
            height={24}
            className="h-6 w-6 shrink-0 rounded-full object-cover object-top"
            style={{ background: `color-mix(in srgb, ${side.colour} 20%, transparent)`, boxShadow: `0 0 0 1px ${side.colour}` }}
          />
        )}
        <span className="truncate text-label-medium text-text-primary">{name}</span>
        {player.shirt != null && <span className="text-stat-xs text-text-primary/40">#{player.shirt}</span>}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-[5px]">
        {facts.map((f) => (
          <span
            key={f.label}
            className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-text-primary/[0.07] bg-text-primary/[0.05] px-2 py-[5px] text-label-small text-text-primary/75"
          >
            {f.swatch}
            {f.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function SubRow({
  sub, colour, on, onEnter, onLeave, onClick,
}: {
  sub: LineupPlayer; colour: string; on: boolean;
  onEnter: () => void; onLeave: () => void; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onClick={onClick}
      className="grid grid-cols-[40px_minmax(0,1fr)] items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors duration-200 hover:border-text-primary/[0.14]"
      style={{ background: on ? ink(0.05) : ink(0.015), borderColor: on ? ink(0.16) : ink(0.05) }}
    >
      <span className="text-stat-xs text-text-primary/55">{sub.sub_on ? at(sub.sub_on) : ""}</span>
      <div className="flex min-w-0 items-center gap-2.5">
        {sub.photo_url && (
          <Image
            src={sub.photo_url}
            alt=""
            width={26}
            height={26}
            className="h-[26px] w-[26px] shrink-0 rounded-full object-cover object-top"
            style={{ background: `color-mix(in srgb, ${colour} 20%, transparent)`, boxShadow: `0 0 0 1px color-mix(in srgb, ${colour} 50%, transparent)` }}
          />
        )}
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex min-w-0 items-center gap-[7px]">
            <Triangle />
            <span className="truncate text-label-medium text-text-primary">{sub.name}</span>
            {sub.goals.length > 0 && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ink(1) }} />}
            {(sub.red || sub.yellow) && <CardSwatch colour={sub.red ? RED : YELLOW} />}
          </div>
          <div className="flex min-w-0 items-center gap-[7px]">
            <Triangle down />
            <span className="truncate text-body-small text-text-primary/45">{sub.sub_on?.for}</span>
          </div>
        </div>
      </div>
    </button>
  );
}

function Legend({ swatch, children }: { swatch: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-[5px] whitespace-nowrap">
      {swatch}
      {children}
    </span>
  );
}

function CardSwatch({ colour }: { colour: string }) {
  return <span className="h-2.5 w-[7px] shrink-0 rounded-[1.5px]" style={{ background: colour }} />;
}

function Triangle({ down = false, size = 9 }: { down?: boolean; size?: number }) {
  return (
    <svg width={size} height={(size * 10) / 12} viewBox="0 0 12 10" aria-hidden className="shrink-0">
      <path d={down ? "M0 0H12L6 10Z" : "M6 0 12 10H0Z"} fill={down ? RED : GREEN} />
    </svg>
  );
}
