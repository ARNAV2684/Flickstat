import Link from "next/link";
import type { FormTableRow } from "@/types/team";

/**
 * Form Table — last-5 results for the top 8 teams by recent form.
 * Colour-coded dots: green (W), grey (D), red (L).
 */

const TOP_N = 8;

const FORM_DOT: Record<string, { bg: string; label: string }> = {
  W: { bg: "rgba(74,222,128,0.85)", label: "Win" },
  D: { bg: "rgba(160,160,170,0.5)", label: "Draw" },
  L: { bg: "rgba(248,113,113,0.7)", label: "Loss" },
};

interface Props {
  formTable: FormTableRow[];
}

export function FormTable({ formTable }: Props) {
  const top = formTable.slice(0, TOP_N);
  if (top.length === 0) return null;

  return (
    <div>
      <p className="font-mono text-[9px] uppercase tracking-[2.5px] text-white/[0.13] mb-3">
        Form Guide &middot; Last 5
      </p>

      <div className="rounded-[var(--radius-card)] border border-white/[0.04] bg-white/[0.018] overflow-hidden">
        {top.map((row, i) => {
          const colour = row.colour_primary ?? "#555";
          const slug = row.normalized_name.replace(/ /g, "-");
          const formChars = (row.form ?? "").split("");

          return (
            <Link key={row.lens_team_id} href={`/team/${slug}`} className="block">
              <div
                className="flex items-center px-3 py-2.5 transition-colors hover:bg-white/[0.02]"
                style={{ borderLeft: `2.5px solid ${colour}` }}
              >
                {/* Rank */}
                <span className="w-4 font-mono text-[10px] font-bold text-white/25 text-center shrink-0">
                  {i + 1}
                </span>

                {/* Badge + Name */}
                <div className="flex-1 flex items-center gap-2 pl-1.5 min-w-0">
                  {row.badge_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={row.badge_url} alt="" className="w-4 h-4 object-contain shrink-0" />
                  )}
                  <span className="text-[11px] font-semibold text-white/70 truncate">
                    {row.team_name}
                  </span>
                </div>

                {/* Form dots */}
                <div className="flex items-center gap-1.5 mx-3">
                  {formChars.map((ch, j) => {
                    const dot = FORM_DOT[ch];
                    if (!dot) return null;
                    return (
                      <div
                        key={j}
                        className="w-[18px] h-[18px] rounded-[4px] flex items-center justify-center"
                        style={{ background: dot.bg }}
                        title={dot.label}
                      >
                        <span className="text-[8px] font-bold text-black/60">{ch}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Form points */}
                <span className="w-8 font-mono text-[13px] font-black text-white/70 text-right whitespace-nowrap">
                  {row.form_points}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
