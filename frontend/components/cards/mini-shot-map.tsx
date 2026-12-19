import Image from "next/image";
import Link from "next/link";
import type { ShotMapCard } from "@/types/feed";
import { slugify } from "@/lib/utils";
import {
  COL,
  toSvgX as _toSvgX,
  toSvgY as _toSvgY,
  splitLayers,
} from "@/lib/utils/shot-map";

/* ─── SVG dimensions (compact half-pitch) ─── */
const VB_W = 360;
const VB_H = 320;
const PAD_X = 12;
const PAD_Y = 10;
const PITCH_W = VB_W - PAD_X * 2;
const PITCH_H = VB_H - PAD_Y * 2;

const GOAL_H_SVG = 68;
const GOAL_TOP = PAD_Y + (PITCH_H - GOAL_H_SVG) / 2;
const GOAL_NET_W = 16;

function toSvgX(ux: number): number {
  return _toSvgX(ux, PAD_X, PITCH_W);
}
function toSvgY(uy: number): number {
  return _toSvgY(uy, PAD_Y, PITCH_H);
}

export function MiniShotMap({ card }: { card: ShotMapCard }) {
  const slug = slugify(card.player.normalized_name ?? card.player.name);
  const colour = card.player.colour_primary || "#ffffff";
  const goals = card.shots.filter((s) => s.result === "Goal").length;
  const onTarget = card.shots.filter(
    (s) => s.result === "Goal" || s.result === "SavedShot",
  ).length;
  const totalXg = card.shots.reduce((sum, s) => sum + Number(s.xg), 0);

  const { missedBlocked, saved, posts, goalShots } = splitLayers(card.shots);

  /* Penalty area geometry */
  const goalLineX = PAD_X + PITCH_W;
  const paW = (16.5 / 52.5) * PITCH_W;
  const paH = (40.32 / 68) * PITCH_H;
  const paX = goalLineX - paW;
  const paTop = PAD_Y + (PITCH_H - paH) / 2;
  const syW = (5.5 / 52.5) * PITCH_W;
  const syH = (18.32 / 68) * PITCH_H;
  const syX = goalLineX - syW;
  const syTop = PAD_Y + (PITCH_H - syH) / 2;
  const penSpotX = goalLineX - (11 / 52.5) * PITCH_W;
  const penSpotY = PAD_Y + PITCH_H / 2;
  const arcR = (9.15 / 52.5) * PITCH_W;
  const goalPostBot = GOAL_TOP + GOAL_H_SVG;
  const goalNetRight = goalLineX + GOAL_NET_W;

  return (
    <Link href={`/player/${slug}`}>
      <div
        className="rounded-[var(--radius-card)] p-4 border border-white/[0.06] hover:border-white/[0.12] transition-colors"
        style={{ background: "#0a0a0a" }}
      >
        {/* Player header */}
        <div className="flex items-center gap-2 mb-3">
          {card.player.photo_url && (
            <Image
              src={card.player.photo_url}
              alt={card.player.name}
              width={24}
              height={24}
              className="rounded-full object-cover bg-white/5"
            />
          )}
          <p className="text-[#e8e8e8] text-label-medium">
            {card.player.name}
          </p>
          {card.player.badge_url && (
            <Image src={card.player.badge_url} alt="" width={16} height={16} className="ml-auto" />
          )}
        </div>

        {/* Pitch — glassmorphism */}
        <div
          className="relative w-full overflow-hidden rounded-lg"
          style={{
            aspectRatio: `${VB_W} / ${VB_H}`,
            background: "rgba(255,255,255,0.018)",
            border: "1px solid rgba(255,255,255,0.045)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.03), 0 0 20px rgba(0,0,0,0.2)",
          }}
        >
          {/* Glass sheen */}
          <div
            className="absolute top-0 left-0 w-1/2 h-1/2 pointer-events-none z-10"
            style={{
              background:
                "linear-gradient(135deg, rgba(255,255,255,0.025) 0%, transparent 60%)",
              borderRadius: "8px 0 0 0",
            }}
          />

          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full"
          >
            <defs>
              <linearGradient id="miniShotTint" x1="0.3" y1="0" x2="0.7" y2="1">
                <stop offset="0%" stopColor={colour} stopOpacity="0.04" />
                <stop offset="100%" stopColor={colour} stopOpacity="0.008" />
              </linearGradient>
              <filter id="miniGoalGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="1.5" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Glass tint */}
            <rect x="0" y="0" width={VB_W} height={VB_H} fill="url(#miniShotTint)" />

            {/* Pitch markings */}
            <rect
              x={PAD_X} y={PAD_Y} width={PITCH_W} height={PITCH_H} rx="2"
              fill="none" stroke="rgba(255,255,255,0.045)" strokeWidth="1"
            />
            <rect
              x={paX} y={paTop} width={paW} height={paH}
              fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth="0.6"
            />
            <rect
              x={syX} y={syTop} width={syW} height={syH}
              fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.6"
            />
            <circle cx={penSpotX} cy={penSpotY} r="1.5" fill="rgba(255,255,255,0.06)" />
            <path
              d={`M ${paX} ${paTop + 8} A ${arcR} ${arcR} 0 0 0 ${paX} ${paTop + paH - 8}`}
              fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="0.6"
            />

            {/* Half-way arc */}
            {(() => {
              const hR = PITCH_H * 0.12;
              const cx = PAD_X;
              const cy = PAD_Y + PITCH_H / 2;
              return (
                <path
                  d={`M ${cx} ${cy - hR} A ${hR} ${hR} 0 0 1 ${cx} ${cy + hR}`}
                  fill="none" stroke="rgba(255,255,255,0.025)" strokeWidth="0.6"
                />
              );
            })()}

            {/* Goal net */}
            <rect
              x={goalLineX} y={GOAL_TOP} width={GOAL_NET_W} height={GOAL_H_SVG} rx="1"
              fill="rgba(255,255,255,0.012)"
            />
            {[1, 2, 3, 4].map((i) => (
              <line
                key={`nv-${i}`}
                x1={goalLineX + (i * GOAL_NET_W) / 5}
                y1={GOAL_TOP}
                x2={goalLineX + (i * GOAL_NET_W) / 5}
                y2={goalPostBot}
                stroke="rgba(255,255,255,0.035)" strokeWidth="0.2"
              />
            ))}
            {[1, 2].map((i) => (
              <line
                key={`nh-${i}`}
                x1={goalLineX}
                y1={GOAL_TOP + (i * GOAL_H_SVG) / 3}
                x2={goalNetRight}
                y2={GOAL_TOP + (i * GOAL_H_SVG) / 3}
                stroke="rgba(255,255,255,0.025)" strokeWidth="0.2"
              />
            ))}
            <line
              x1={goalLineX} y1={GOAL_TOP} x2={goalLineX} y2={goalPostBot}
              stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" strokeLinecap="round"
            />
            <line
              x1={goalLineX} y1={GOAL_TOP} x2={goalNetRight} y2={GOAL_TOP}
              stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" strokeLinecap="round"
            />
            <line
              x1={goalLineX} y1={goalPostBot} x2={goalNetRight} y2={goalPostBot}
              stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" strokeLinecap="round"
            />

            {/* Layer 1: Missed + Blocked */}
            <g>
              {missedBlocked.map((s, i) => (
                <circle
                  key={`m-${i}`}
                  cx={toSvgX(s.x)} cy={toSvgY(s.y)}
                  r="2.5" fill="rgba(150,150,160,0.30)"
                />
              ))}
            </g>

            {/* Layer 2: Saved */}
            <g>
              {saved.map((s, i) => (
                <g key={`s-${i}`}>
                  <circle
                    cx={toSvgX(s.x)} cy={toSvgY(s.y)} r="3.5"
                    fill="none" stroke={COL.SavedShot} strokeWidth="0.5" opacity="0.30"
                  />
                  <circle
                    cx={toSvgX(s.x)} cy={toSvgY(s.y)} r="2"
                    fill={COL.SavedShot} opacity="0.45"
                  />
                </g>
              ))}
            </g>

            {/* Layer 3: Post */}
            <g>
              {posts.map((s, i) => (
                <g key={`p-${i}`}>
                  <circle
                    cx={toSvgX(s.x)} cy={toSvgY(s.y)} r="3"
                    fill="none" stroke={COL.ShotOnPost} strokeWidth="0.6" opacity="0.50"
                  />
                  <circle
                    cx={toSvgX(s.x)} cy={toSvgY(s.y)} r="1.5"
                    fill={COL.ShotOnPost} opacity="0.55"
                  />
                </g>
              ))}
            </g>

            {/* Layer 4: Goals (team colour glow) */}
            <g>
              {goalShots.map((s, i) => {
                const cx = toSvgX(s.x);
                const cy = toSvgY(s.y);
                return (
                  <g key={`g-${i}`}>
                    <circle cx={cx} cy={cy} r="6" fill={colour} opacity="0.04" />
                    <circle cx={cx} cy={cy} r="4.5" fill={colour} opacity="0.07" />
                    <circle
                      cx={cx} cy={cy} r="3"
                      fill={colour} opacity="0.88"
                      filter="url(#miniGoalGlow)"
                    />
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Stats footer */}
        <div className="flex items-center justify-between mt-2 text-body-small text-white/25">
          <span>
            {card.shots.length} shots · {onTarget} on target
          </span>
          <span>
            {totalXg.toFixed(1)} xG ·{" "}
            <span className="text-white/50">{goals} goals</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
