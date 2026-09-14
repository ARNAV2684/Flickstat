"use client";

import Link from "next/link";
import Image from "next/image";
import type { FormationPlayer } from "@/types/team";

interface Props {
  formation: string;
  players: FormationPlayer[];
  teamColour: string | null;
}

/* ── Formation template coordinates ──
   Each formation maps position codes to [x%, y%] on a half-field portrait.
   x: 0 = left touchline, 100 = right touchline
   y: 0 = top (attacking end), 100 = bottom (GK end)

   Position codes from WhoScored:
   GK, DR, DC, DL, DMC, MC, MR, ML, AMC, AML, AMR, FW, FWL, FWR, Sub
*/

const FORMATIONS: Record<string, Record<string, [number, number]>> = {
  "4-2-3-1": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    DMC_1:[62, 50], DMC_2:[38, 50],
    AMR:  [82, 30], AMC:  [50, 32], AML:  [18, 30],
    FW:   [50, 12],
  },
  "4-3-3": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    MC_1: [68, 48], MC_2: [50, 44], MC_3: [32, 48],
    FWR:  [78, 16], FW:   [50, 12], FWL:  [22, 16],
  },
  "4-4-2": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    MR:   [82, 48], MC_1: [62, 48], MC_2: [38, 48], ML:   [18, 48],
    FW_1: [62, 14], FW_2: [38, 14],
  },
  "4-4-1-1": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    MR:   [82, 48], MC_1: [62, 48], MC_2: [38, 48], ML:   [18, 48],
    AMC:  [50, 28],
    FW:   [50, 12],
  },
  "4-1-4-1": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    DMC:  [50, 54],
    MR:   [82, 38], MC_1: [62, 38], MC_2: [38, 38], ML:   [18, 38],
    FW:   [50, 12],
  },
  "4-3-2-1": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    MC_1: [68, 50], MC_2: [50, 46], MC_3: [32, 50],
    AMR:  [68, 28], AML:  [32, 28],
    FW:   [50, 12],
  },
  "4-2-2-2": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    DMC_1:[62, 52], DMC_2:[38, 52],
    AMR:  [68, 32], AML:  [32, 32],
    FW_1: [62, 14], FW_2: [38, 14],
  },
  "4-1-2-1-2": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    DMC:  [50, 56],
    MC_1: [66, 42], MC_2: [34, 42],
    AMC:  [50, 30],
    FW_1: [62, 14], FW_2: [38, 14],
  },
  "4-3-1-2": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    MC_1: [68, 50], MC_2: [50, 46], MC_3: [32, 50],
    AMC:  [50, 30],
    FW_1: [62, 14], FW_2: [38, 14],
  },
  "4-5-1": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    MR:   [82, 44], MC_1: [62, 46], MC_2: [50, 42], MC_3: [38, 46], ML: [18, 44],
    FW:   [50, 12],
  },
  "4-2-1-3": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    DMC_1:[62, 52], DMC_2:[38, 52],
    AMC:  [50, 34],
    FWR:  [78, 14], FW:   [50, 12], FWL:  [22, 14],
  },
  "4-2-4": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    DMC_1:[62, 48], DMC_2:[38, 48],
    FWR:  [82, 18], FW_1: [60, 14], FW_2: [40, 14], FWL:  [18, 18],
  },
  "3-5-2": {
    GK:   [50, 90],
    DC_1: [70, 72], DC_2: [50, 74], DC_3: [30, 72],
    MR:   [86, 46], MC_1: [64, 46], MC_2: [50, 42], MC_3: [36, 46], ML: [14, 46],
    FW_1: [62, 14], FW_2: [38, 14],
  },
  "3-4-3": {
    GK:   [50, 90],
    DC_1: [70, 72], DC_2: [50, 74], DC_3: [30, 72],
    MR:   [82, 46], MC_1: [62, 46], MC_2: [38, 46], ML:   [18, 46],
    FWR:  [78, 16], FW:   [50, 12], FWL:  [22, 16],
  },
  "3-4-2-1": {
    GK:   [50, 90],
    DC_1: [70, 72], DC_2: [50, 74], DC_3: [30, 72],
    MR:   [82, 48], MC_1: [62, 48], MC_2: [38, 48], ML:   [18, 48],
    AMR:  [66, 28], AML:  [34, 28],
    FW:   [50, 12],
  },
  "3-4-1-2": {
    GK:   [50, 90],
    DC_1: [70, 72], DC_2: [50, 74], DC_3: [30, 72],
    MR:   [82, 48], MC_1: [62, 48], MC_2: [38, 48], ML:   [18, 48],
    AMC:  [50, 30],
    FW_1: [62, 14], FW_2: [38, 14],
  },
  "5-4-1": {
    GK:   [50, 90],
    DR:   [86, 66], DC_1: [66, 72], DC_2: [50, 74], DC_3: [34, 72], DL: [14, 66],
    MR:   [82, 44], MC_1: [62, 44], MC_2: [38, 44], ML:   [18, 44],
    FW:   [50, 12],
  },
  "5-3-2": {
    GK:   [50, 90],
    DR:   [86, 66], DC_1: [66, 72], DC_2: [50, 74], DC_3: [34, 72], DL: [14, 66],
    MC_1: [68, 46], MC_2: [50, 42], MC_3: [32, 46],
    FW_1: [62, 14], FW_2: [38, 14],
  },
  "3-5-1-1": {
    GK:   [50, 90],
    DC_1: [70, 72], DC_2: [50, 74], DC_3: [30, 72],
    MR:   [86, 46], MC_1: [64, 46], MC_2: [50, 42], MC_3: [36, 46], ML: [14, 46],
    AMC:  [50, 26],
    FW:   [50, 12],
  },
  "4-1-3-2": {
    GK:   [50, 90],
    DR:   [84, 68], DC_1: [62, 72], DC_2: [38, 72], DL:   [16, 68],
    DMC:  [50, 50],
    AMR:  [78, 32], AMC:  [50, 32], AML:  [22, 32],
    FW_1: [62, 12], FW_2: [38, 12],
  },
  "3-1-4-2": {
    GK:   [50, 90],
    DC_1: [70, 72], DC_2: [50, 74], DC_3: [30, 72],
    DMC:  [50, 56],
    MR:   [82, 40], MC_1: [62, 40], MC_2: [38, 40], ML:   [18, 40],
    FW_1: [62, 14], FW_2: [38, 14],
  },
};

/* ── Where each WhoScored position code naturally sits ──
   Same coordinate space as the templates above: y=90 is the goalkeeper, y=12
   the centre-forward, x=50 the middle, x=18/82 the touchlines.

   This is the FULL set WhoScored emits, including the codes the templates
   omit (DML/DMR/DMC, FWL/FWR), which is the point: when a code has no slot
   named after it, this is what decides where the player belongs. An unknown
   code lands in central midfield, the least-wrong place to be wrong. */
const POSITION_ANCHOR: Record<string, [number, number]> = {
  GK:  [50, 90],
  DL:  [18, 72], DC:  [50, 73], DR:  [82, 72],
  DML: [18, 58], DMC: [50, 58], DMR: [82, 58],
  ML:  [18, 48], MC:  [50, 48], MR:  [82, 48],
  AML: [22, 30], AMC: [50, 30], AMR: [78, 30],
  FWL: [34, 14], FW:  [50, 13], FWR: [66, 14],
};

function positionAnchor(pos: string | null | undefined): [number, number] {
  return POSITION_ANCHOR[(pos ?? "").toUpperCase()] ?? [50, 48];
}

/* ── Map WS position codes to template slot keys ──
   WhoScored uses: GK, DR, DC, DL, DMC, MC, MR, ML, AMC, AML, AMR, FW
   Templates use suffixes like DC_1, DC_2 for multiple players in same role.
   This function assigns players to slots based on their position code. */
function assignPlayersToSlots(
  formation: string,
  players: FormationPlayer[]
): { player: FormationPlayer; x: number; y: number }[] {
  const template = FORMATIONS[formation];
  if (!template) return [];

  // Group players by position code
  const byPosition: Record<string, FormationPlayer[]> = {};
  for (const p of players) {
    const pos = p.position_ws;
    if (!byPosition[pos]) byPosition[pos] = [];
    byPosition[pos].push(p);
  }

  const assigned: { player: FormationPlayer; x: number; y: number }[] = [];
  const usedSlots = new Set<string>();

  // For each slot in the template, find a matching player
  const slotEntries = Object.entries(template);

  for (const [slotKey, [x, y]] of slotEntries) {
    // Extract base position from slot key (e.g., "DC_1" -> "DC", "FW" -> "FW")
    const basePos = slotKey.replace(/_\d+$/, "");

    if (byPosition[basePos] && byPosition[basePos].length > 0) {
      const player = byPosition[basePos].shift()!;
      assigned.push({ player, x, y });
      usedSlots.add(slotKey);
    }
  }

  // Whatever is left over is placed by WHERE THE PLAYER ACTUALLY PLAYS.
  //
  // This used to zip the two leftover lists together by array index:
  //
  //     for (let i = 0; i < unassigned.length && i < emptySlots.length; i++)
  //       assigned.push({ player: unassigned[i], ...emptySlots[i] });
  //
  // which put whoever happened to come first in the array into whichever slot
  // happened to come first in the template. Chelsea's 3-4-2-1 is the clearest
  // case: the template names its slots MR/MC_1/MC_2/ML/AMR/AML, WhoScored
  // reports Hato as DML, Gusto as DMR and Palmer and Rogers as AMC, so NONE of
  // the four matched by name and all four fell through to the zip — putting
  // the wing-backs ahead of the attacking midfielders.
  //
  // It is not a one-formation typo. WhoScored emits sixteen position codes and
  // these templates were written for a subset, so DML/DMR (138 starters each),
  // FWL/FWR (122 each) and DMC (921) can all miss a literal slot name and land
  // here. Matching on the pitch position each code implies fixes every one of
  // them at once, and leaves the exact-name pass above untouched as the
  // preferred path.
  const unassigned = players.filter(
    (p) => !assigned.some((a) => a.player === p)
  );
  const emptySlots = slotEntries.filter(([k]) => !usedSlots.has(k));

  const remaining = emptySlots.map(([, [x, y]]) => ({ x, y, taken: false }));

  // Best pair first, rather than in list order: a greedy left-to-right walk
  // would let the first player claim a slot a later, better-suited player
  // needed. Eleven players is small enough that the exhaustive scan is free.
  const pending = unassigned.map((player) => ({
    player,
    home: positionAnchor(player.position_ws),
  }));

  while (pending.length > 0 && remaining.some((s) => !s.taken)) {
    let bestPlayer = -1;
    let bestSlot = -1;
    let bestDist = Infinity;

    for (let pi = 0; pi < pending.length; pi++) {
      const { home } = pending[pi];
      for (let si = 0; si < remaining.length; si++) {
        if (remaining[si].taken) continue;
        const dx = remaining[si].x - home[0];
        const dy = remaining[si].y - home[1];
        // Vertical error matters more than horizontal: a right-back shown on
        // the left is odd, a right-back shown as a striker is wrong.
        const dist = dx * dx + dy * dy * 4;
        if (dist < bestDist) {
          bestDist = dist;
          bestPlayer = pi;
          bestSlot = si;
        }
      }
    }

    if (bestPlayer === -1 || bestSlot === -1) break;
    const slot = remaining[bestSlot];
    slot.taken = true;
    assigned.push({ player: pending[bestPlayer].player, x: slot.x, y: slot.y });
    pending.splice(bestPlayer, 1);
  }

  return assigned;
}

/* ── SVG pitch dimensions ── */
const W = 359;
const H = 580;
const P = 10;
const fW = W - P * 2;
const fH = H - P * 2;
const LINE = "rgba(var(--fs-ink-rgb),0.04)";
const ARC = "rgba(var(--fs-ink-rgb),0.13)"; // subtle but readable line for centre-circle + penalty arc

export function FormationPitch({
  formation,
  players,
  teamColour,
}: Props) {
  const colour = teamColour ?? "#888888";
  const assigned = assignPlayersToSlots(formation, players);

  return (
    <div className="bg-text-primary/[0.015] border border-text-primary/[0.04] rounded-[14px] overflow-hidden relative md:max-w-md md:mx-auto">
      {/* Formation label */}
      <div className="absolute top-2.5 right-3 z-20">
        <span className="font-mono text-[10px] font-bold tracking-[1px] text-text-primary/25">
          {formation}
        </span>
      </div>

      {/* Half-field container */}
      <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
        {/* SVG pitch markings */}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="absolute inset-0 w-full h-full z-0"
        >
          <defs>
            <linearGradient id="pitchGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colour} stopOpacity="0.01" />
              <stop offset="100%" stopColor={colour} stopOpacity="0.005" />
            </linearGradient>
          </defs>
          <rect width={W} height={H} fill="url(#pitchGrad)" />

          {/* Outer boundary */}
          <rect x={P} y={P} width={fW} height={fH} rx="5" stroke={LINE} strokeWidth="0.8" fill="none" />

          {/* Halfway line at top */}
          <line x1={P} y1={P} x2={P + fW} y2={P} stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth="1" />

          {/* Centre circle — drawn as a full circle centred on the halfway line.
              The top half falls outside the SVG viewBox and is clipped, so only
              the bottom half (bulging into the attacking half) is visible. This
              avoids an SVG arc-path edge case where chord ≈ 2×radius rendered
              nothing in some browsers. */}
          <circle
            cx={W / 2}
            cy={P}
            r={fW * 0.22}
            fill="none"
            stroke={ARC}
            strokeWidth="1.1"
          />
          {/* Centre mark on the halfway line */}
          <circle cx={W / 2} cy={P} r="1.8" fill="rgba(var(--fs-ink-rgb),0.15)" />

          {/* Penalty box */}
          <rect x={P + fW * 0.13} y={H - P - fH * 0.28} width={fW * 0.74} height={fH * 0.28} stroke={LINE} strokeWidth="0.6" fill="none" />

          {/* Six-yard box */}
          <rect x={P + fW * 0.3} y={H - P - fH * 0.1} width={fW * 0.4} height={fH * 0.1} stroke={LINE} strokeWidth="0.5" fill="none" />

          {/* Goal */}
          <rect x={P + fW * 0.36} y={H - P} width={fW * 0.28} height="8" rx="2" stroke="rgba(var(--fs-ink-rgb),0.06)" strokeWidth="0.7" fill="none" />

          {/* Penalty spot */}
          <circle cx={W / 2} cy={H - P - fH * 0.19} r="2" fill="rgba(var(--fs-ink-rgb),0.04)" />

          {/* Penalty arc */}
          <path
            d={`M ${P + fW * 0.35},${H - P - fH * 0.28} A ${fW * 0.15} ${fW * 0.15} 0 0 0 ${P + fW * 0.65},${H - P - fH * 0.28}`}
            stroke={ARC} strokeWidth="1" fill="none"
          />
        </svg>

        {/* Player nodes at template positions */}
        {assigned.map(({ player: p, x, y }, i) => {
          const playerHref = p.normalized_name ? `/player/${p.normalized_name.replace(/ /g, "-")}` : null;

          const content = (
            <>
              {/* Avatar */}
              <div className="relative">
                <div
                  className="w-[50px] h-[50px] rounded-full overflow-hidden border-2 border-text-primary/[0.08] shadow-[0_2px_10px_rgba(0,0,0,0.5)]"
                  style={{ backgroundColor: `${colour}0d` }}
                >
                  {p.cutout_url || p.photo_url ? (
                    <Image
                      src={p.cutout_url ?? p.photo_url!}
                      alt={p.short_name}
                      width={50}
                      height={50}
                      className="w-full h-full object-cover brightness-[0.95] contrast-[1.05]"
                    />
                  ) : (
                    <span
                      className="flex items-center justify-center w-full h-full font-mono text-base font-bold"
                      style={{ color: `${colour}59` }}
                    >
                      {p.name.charAt(0)}
                    </span>
                  )}
                </div>
              </div>

              {/* Name */}
              <span
                className="mt-[5px] text-[8.5px] font-bold text-text-primary/70 text-center whitespace-nowrap"
                style={{ textShadow: "0 1px 3px rgba(0,0,0,0.6)" }}
              >
                {p.short_name}
              </span>
            </>
          );

          const positionStyle = {
            left: `${x}%`,
            top: `${y}%`,
            transform: "translate(-50%, -50%)",
            opacity: 0,
            animation: `formationFadeIn 0.4s ease-out ${i * 60}ms forwards`,
          };

          return playerHref ? (
            <Link
              key={p.lens_player_id ?? `player-${i}`}
              href={playerHref}
              className="absolute z-10 flex flex-col items-center"
              style={positionStyle}
            >
              {content}
            </Link>
          ) : (
            <div
              key={p.lens_player_id ?? `player-${i}`}
              className="absolute z-10 flex flex-col items-center pointer-events-none"
              style={positionStyle}
            >
              {content}
            </div>
          );
        })}
      </div>

      <style>{`
        @keyframes formationFadeIn {
          from { opacity: 0; transform: translate(-50%, -50%) translateY(8px); }
          to   { opacity: 1; transform: translate(-50%, -50%) translateY(0); }
        }
      `}</style>
    </div>
  );
}
