import { getWcPlayerGrades } from "@/lib/queries/wc/grades";
import { standoutAspect, tierFor, type GradeTier, type AspectScore } from "@/lib/utils/wc/grades";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcPlayerProfile } from "@/types/wc";
import { Shareable } from "@/components/ui/shareable";

/**
 * Flickstat Grade card — the marquee "standout" surface on the WC player page.
 * Proprietary aspect scores + an overall grade from this player's within-position
 * percentiles (`lib/utils/wc/grades`). A radial gauge anchors the overall; each
 * aspect is a gradient bar (glowing when elite) with its component percentiles
 * shown beneath (transparent, not a black box). Data-gated, tagged `wc-player`.
 */

const TIER_COLOR: Record<GradeTier, string> = {
  Elite: WC_THEME.gold,
  Excellent: "#5cd08f",
  Strong: "#56b6e8",
  Solid: "#9aa7b2",
  Contributor: "#7c8696",
};

// Only the standout tiers get a label chip — "Solid"/"Contributor" add little
// over the number, so we omit them and let the gauge speak.
const SHOWN_TIERS: GradeTier[] = ["Elite", "Excellent", "Strong"];

const METRIC_LABEL: Record<string, string> = {
  goals: "Goals", npxg: "npxG", shots: "Shots", assists: "Assists", xa: "xA",
  key_passes: "Key Passes", prog_passes: "Prog Passes", take_ons: "Take-Ons",
  pass_accuracy: "Pass %", passes: "Passes", tackles: "Tackles",
  interceptions: "Interceptions", clearances: "Clearances", recoveries: "Recoveries",
  aerials: "Aerials", saves: "Saves", claims: "Claims", sweeper: "Sweeper",
};

const POSITION_PLURAL: Record<string, string> = {
  Forward: "forwards", Midfielder: "midfielders", Defender: "defenders", Goalkeeper: "goalkeepers",
};

/* ── Radial overall gauge ─────────────────────────────────────────────────── */
function OverallGauge({ score, colour }: { score: number; colour: string }) {
  const R = 40;
  const C = 2 * Math.PI * R;
  const dash = (Math.max(0, Math.min(score, 100)) / 100) * C;

  return (
    <svg viewBox="0 0 100 100" className="h-[104px] w-[104px] shrink-0">
      <defs>
        <linearGradient id="gradeArc" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={colour} stopOpacity="0.6" />
          <stop offset="100%" stopColor={colour} stopOpacity="1" />
        </linearGradient>
        <filter id="gradeGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6.5" />
      <circle
        cx="50" cy="50" r={R} fill="none"
        stroke="url(#gradeArc)" strokeWidth="6.5" strokeLinecap="round"
        strokeDasharray={`${dash} ${C}`}
        transform="rotate(-90 50 50)"
        filter="url(#gradeGlow)"
      />
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central"
        fontSize="33" fontWeight="800" fontFamily="monospace" fill={colour}>
        {score}
      </text>
    </svg>
  );
}

/* ── Aspect bar ───────────────────────────────────────────────────────────── */
function AspectBar({ aspect }: { aspect: AspectScore }) {
  const colour = TIER_COLOR[tierFor(aspect.score)];
  const elite = aspect.score >= 85;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[14px] font-bold tracking-wide text-white/90">{aspect.label}</span>
        <span className="font-mono text-[16px] font-bold tabular-nums leading-none" style={{ color: colour }}>
          {aspect.score}
        </span>
      </div>
      <div className="h-[8px] w-full overflow-hidden rounded-full bg-white/[0.05]">
        <div
          className="h-full rounded-full transition-[width] duration-700"
          style={{
            width: `${aspect.score}%`,
            background: `linear-gradient(90deg, ${colour}80, ${colour})`,
            boxShadow: elite ? `0 0 10px ${colour}80` : undefined,
          }}
        />
      </div>
      <p className="mt-2 font-mono text-[12px] leading-relaxed tracking-wide text-white/60">
        {aspect.components.map((c) => `${METRIC_LABEL[c.key] ?? c.key} ${c.value}`).join("   ·   ")}
      </p>
    </div>
  );
}

export async function WcPlayerGrades({ player }: { player: WcPlayerProfile }) {
  const grades = await getWcPlayerGrades(player.lens_wc_player_id);
  if (!grades) return null;

  const overallColour = TIER_COLOR[grades.tier];
  const showTier = SHOWN_TIERS.includes(grades.tier);
  const standout = standoutAspect(grades);
  const aspects = [...grades.aspects].sort((a, b) => b.score - a.score);

  return (
    <Shareable
      filename={`flickstat-wc-grades-${player.lens_wc_player_id}`}
      shareTitle="Flickstat Grade"
      bgColor="#0c0b0a"
    >
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.08] p-5 md:p-6">
        {/* Layered background: deep base + tier wash + gold hairline */}
        <div className="pointer-events-none absolute inset-0" style={{ background: "#0c0b0a" }} />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              `radial-gradient(ellipse 70% 110% at 100% -10%, ${overallColour}22, transparent 55%),` +
              `radial-gradient(ellipse 60% 90% at -5% 0%, ${WC_THEME.gold}12, transparent 55%)`,
          }}
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${WC_THEME.gold}80, transparent)` }}
        />

        <div className="relative">
          <div className="mb-4 flex items-center justify-between gap-2">
            <span className="font-mono text-[18px] font-bold uppercase tracking-[2.5px]" style={{ color: WC_THEME.gold }}>
              Flickstat Grade
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-orange-500">
              vs {POSITION_PLURAL[grades.position]} · WC 2026
            </span>
          </div>

          {/* Overall hero: gauge + tier + standout */}
          <div className="mb-6 flex items-center gap-5">
            <OverallGauge score={grades.overall} colour={overallColour} />
            <div className="min-w-0 flex-1">
              {showTier && (
                <div
                  className="inline-flex rounded-full px-3 py-1 text-[14px] font-bold uppercase tracking-wide"
                  style={{ background: `${overallColour}22`, color: overallColour }}
                >
                  {grades.tier}
                </div>
              )}
              <p className={`font-mono text-[12px] uppercase tracking-wide text-white/45 ${showTier ? "mt-2" : ""}`}>
                Overall grade · World Cup 2026
              </p>
              {standout && (
                <div className="mt-3 flex items-center gap-2">
                  <span className="font-mono text-[14px] uppercase tracking-[1.5px] text-orange-500">Standout</span>
                  <span className="text-[14px] font-bold" style={{ color: TIER_COLOR[tierFor(standout.score)] }}>
                    {standout.label}
                  </span>
                  <span className="font-mono text-[14px] font-bold tabular-nums" style={{ color: TIER_COLOR[tierFor(standout.score)] }}>
                    {standout.score}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Aspect bars */}
          <div className="space-y-5">
            {aspects.map((a) => (
              <AspectBar key={a.key} aspect={a} />
            ))}
          </div>

          <p className="mt-5 border-t border-white/[0.06] pt-3 font-mono text-[11px] uppercase tracking-widest text-white/30">
            Percentile grade · weighted by role · per 90
          </p>
        </div>
      </section>
    </Shareable>
  );
}
