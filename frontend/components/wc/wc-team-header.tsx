import Image from "next/image";
import Link from "next/link";
import { wcGroupHref } from "@/lib/constants/wc";
import type { WcTeamProfile } from "@/types/wc";

/**
 * Nation page header — badge, country, FIFA code, group link, themed with the
 * nation accent, plus a summary strip (WC appearances · titles · best finish)
 * derived from the all-time record.
 */
function SummaryTile({
  value,
  label,
  accent,
  className,
}: {
  value: string;
  label: string;
  accent?: string;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.03] px-4 py-3 text-center ${className ?? ""}`}
    >
      <div
        className="font-mono text-[20px] font-black leading-tight"
        style={accent ? { color: accent } : { color: "var(--color-text-primary)" }}
      >
        {value}
      </div>
      <div className="font-mono text-[11px] uppercase tracking-wide text-text-primary/40 mt-1.5">
        {label}
      </div>
    </div>
  );
}

export function WcTeamHeader({
  team,
  accent,
}: {
  team: WcTeamProfile;
  accent: string;
}) {
  const s = team.historySummary;
  const bestFinish = s?.bestFinish
    ? s.bestFinish === "Winner"
      ? `Winners${s.bestFinishYears.length ? ` (${s.bestFinishYears.length}×)` : ""}`
      : s.bestFinish
    : "—";

  return (
    <div
      className="relative overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.08]"
      style={{
        background: `linear-gradient(135deg, ${accent}26, rgba(var(--fs-ink-rgb),0.02) 55%)`,
      }}
    >
      <div className="p-5 md:p-6">
        <div className="flex items-center gap-4 md:gap-5">
          {team.badge_url && (
            <Image
              src={team.badge_url}
              alt=""
              width={72}
              height={72}
              className="object-contain shrink-0 w-16 h-16 md:w-[72px] md:h-[72px]"
            />
          )}
          <div className="min-w-0">
            <h1 className="text-3xl md:text-4xl font-black tracking-tight text-text-primary leading-tight">
              {team.country_name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {team.fifa_code && (
                <span className="font-mono text-[12px] tracking-wide text-text-primary/45">
                  {team.fifa_code}
                </span>
              )}
              {team.group_label && (
                <Link
                  href={wcGroupHref(team.group_label)}
                  className="text-[12px] font-semibold px-2.5 py-1 rounded-md transition-colors hover:brightness-125"
                  style={{ color: accent, background: `${accent}1f` }}
                >
                  Group {team.group_label}
                </Link>
              )}
            </div>
          </div>
        </div>

        {s && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <SummaryTile value={`${s.appearances}`} label="WC appearances" />
            <SummaryTile
              value={`${s.titles}`}
              label={s.titles === 1 ? "Title" : "Titles"}
              accent={s.titles > 0 ? accent : undefined}
            />
            {/* Best finish can be long ("Winners (5×)") — full width on mobile. */}
            <SummaryTile
              value={bestFinish}
              label="Best finish"
              accent={s.bestFinish === "Winner" ? accent : undefined}
              className="col-span-2 sm:col-span-1"
            />
          </div>
        )}
      </div>
    </div>
  );
}
