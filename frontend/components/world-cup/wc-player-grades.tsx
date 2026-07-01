import { getWcPlayerGrades } from "@/lib/queries/wc/grades";
import { standoutAspect, tierFor, type GradeTier, type AspectScore } from "@/lib/utils/wc-grades";
import { WC_THEME } from "@/lib/constants/wc";
import type { WcPlayerProfile } from "@/types/wc";
import { Shareable } from "@/components/ui/shareable";

/**
 * Flickstat Grade card — the marquee "standout" surface on the WC player page.
 * Proprietary aspect scores + an overall grade from this player's within-position
 * percentiles (`lib/utils/wc-grades`). A radial gauge anchors the overall; each
 * aspect is a labelled section whose component percentiles render as a tile grid
 * (big number + percentile pill + dot-marker rail), so the breakdown is
 * transparent rather than a black box. Data-gated, tagged `wc-player`.
 */

const TIER_COLOR: Record<GradeTier, string> = {
  Elite: WC_THEME.gold,
  Excellent: "#5cd08f",
  Strong: "#56b6e8",
  Solid: "#9aa7b2",
  Developing: "#7c8696",
};

// Only the complimentary tiers get a label chip — "Solid"/"Developing" read as
// a knock, so we omit them and let the gauge speak.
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

/** 62 -> "62nd", 91 -> "91st", 13 -> "13th". */
function ordinal(n: number): string {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

/* ── Percentile stat tile — one component metric behind an aspect ───────────── */
function StatTile({ label, value }: { label: string; value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  const colour = TIER_COLOR[tierFor(pct)];
  return (
    <div className="rounded-[10px] border border-white/[0.06] bg-white/[0.02] p-3">
      <div className="font-mono text-[20px] font-extrabold leading-none tabular-nums text-white/95">
        {Math.round(pct)}
      </div>
      <div className="mt-1.5 truncate font-mono text-[10.5px] uppercase tracking-wide text-white/40">
        {label}
      </div>
      <div
        className="mt-2 inline-block rounded-full border px-1.5 py-[1px] font-mono text-[10px] uppercase tracking-wide"
        style={{ borderColor: `${colour}55`, color: colour, background: `${colour}14` }}
      >
        {ordinal(Math.round(pct))} pct
      </div>
      <div className="relative mt-2.5 h-[4px] w-full rounded-full bg-white/[0.07]">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: colour }} />
        <div
          className="absolute top-1/2 h-[8px] w-[8px] -translate-y-1/2 rounded-full border-2"
          style={{
            left: `calc(${pct}% - 4px)`,
            background: colour,
            borderColor: "#0c0b0a",
            boxShadow: `0 0 6px ${colour}90`,
          }}
        />
      </div>
    </div>
  );
}

/* ── Aspect section — label + score, then a tile grid of its component percentiles ── */
function AspectSection({ aspect }: { aspect: AspectScore }) {
  const colour = TIER_COLOR[tierFor(aspect.score)];
  return (
    <div>
      <div className="mb-2.5 flex items-baseline justify-between gap-2 border-b border-white/[0.06] pb-2">
        <span className="text-[14px] font-bold tracking-wide text-white/90">{aspect.label}</span>
        <span className="font-mono text-[15px] font-bold tabular-nums" style={{ color: colour }}>
          {aspect.score}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {aspect.components.map((c) => (
          <StatTile key={c.key} label={METRIC_LABEL[c.key] ?? c.key} value={c.value} />
        ))}
      </div>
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
      <section className="relative overflow-hidden rounded-[var(--radius-card)] border border-white/[0.06] p-5 md:p-6">
        {/* Layered background: deep base + a single subtle tier wash + gold hairline */}
        <div className="pointer-events-none absolute inset-0" style={{ background: "#0c0b0a" }} />
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 65% 90% at 100% -10%, ${overallColour}14, transparent 55%)`,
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
            <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-[#FF4F38]">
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
                  <span className="font-mono text-[14px] uppercase tracking-[1.5px] text-[#FF4F38]">Standout</span>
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

          {/* Aspect breakdown — one tile grid per aspect */}
          <div className="space-y-6">
            {aspects.map((a) => (
              <AspectSection key={a.key} aspect={a} />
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
