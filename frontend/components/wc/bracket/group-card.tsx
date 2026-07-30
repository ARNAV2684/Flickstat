import Image from "next/image";
import Link from "next/link";
import { wcGroupHref } from "@/lib/constants/wc";
import type { ZoomConfig } from "@/lib/wc/bracket/layout";
import type { GroupRow, GroupStanding, QualificationZone } from "@/lib/wc/bracket/types";

/**
 * One group's standings card, density-driven by the zoom level:
 *   full (L1) — pos · flag · full name · GP W D L GD PTS
 *   pts  (L2) — pos · flag · full name · PTS
 *   code (L3) — pos · 3-letter code · PTS
 * A thin qualification colour bar (left edge) encodes advance / 3rd-contention
 * / eliminated. The header links to the full /worldcup/group/{letter} page.
 */

const ZONE_COLOR: Record<QualificationZone, string> = {
  advance: "#4CAF50", // win-green: top-2 qualify
  thirdContention: "#FFC107", // gold: 3rd, in best-third contention
  eliminated: "rgba(var(--fs-ink-rgb),0.10)", // muted: 4th
};

function Stat({ value, cfg, strong }: { value: number | string; cfg: ZoomConfig; strong?: boolean }) {
  return (
    <span
      className={`shrink-0 text-center font-mono ${strong ? "font-black text-text-primary" : "text-text-primary/45"}`}
      style={{ width: 20, fontSize: cfg.fontPx }}
    >
      {value}
    </span>
  );
}

function Row({ row, cfg }: { row: GroupRow; cfg: ZoomConfig }) {
  const detail = cfg.groupDetail;
  const gd = row.goalDifference > 0 ? `+${row.goalDifference}` : `${row.goalDifference}`;

  return (
    <div
      className="flex items-center gap-1.5 px-2 py-1.5"
      style={{ borderLeft: `3px solid ${ZONE_COLOR[row.qualificationZone]}` }}
    >
      <span
        className="shrink-0 text-center font-mono font-bold text-text-primary/35"
        style={{ width: 14, fontSize: cfg.fontPx }}
      >
        {row.position}
      </span>

      {/* Badge shows at every density (incl. code/L3) so the bracket isn't
          logo-less at the desktop default zoom. */}
      {row.badgeUrl ? (
        <Image
          src={row.badgeUrl}
          alt=""
          width={cfg.badgePx}
          height={cfg.badgePx}
          className="shrink-0 object-contain"
        />
      ) : (
        <span
          className="shrink-0 rounded-full bg-text-primary/[0.07]"
          style={{ width: cfg.badgePx, height: cfg.badgePx }}
        />
      )}

      <span
        className="min-w-0 flex-1 truncate font-semibold text-text-primary/85"
        style={{ fontSize: cfg.fontPx }}
      >
        {detail === "code" ? row.teamCode : row.teamName}
      </span>

      {detail === "full" && (
        <>
          <Stat value={row.played} cfg={cfg} />
          <Stat value={row.won} cfg={cfg} />
          <Stat value={row.drawn} cfg={cfg} />
          <Stat value={row.lost} cfg={cfg} />
          <Stat value={gd} cfg={cfg} />
        </>
      )}
      <Stat value={row.points} cfg={cfg} strong />
    </div>
  );
}

function HeaderCell({ label, cfg }: { label: string; cfg: ZoomConfig }) {
  return (
    <span
      className="shrink-0 text-center font-mono uppercase text-text-primary/25"
      style={{ width: 20, fontSize: Math.max(9, cfg.fontPx - 2.5) }}
    >
      {label}
    </span>
  );
}

export function GroupCard({ group, cfg }: { group: GroupStanding; cfg: ZoomConfig }) {
  const detail = cfg.groupDetail;

  return (
    <div className="overflow-hidden rounded-[10px] border border-text-primary/[0.05] bg-text-primary/[0.018]">
      <Link
        href={wcGroupHref(group.group)}
        className="flex items-center justify-between border-b border-text-primary/[0.05] px-2 py-1.5 transition-colors hover:bg-text-primary/[0.025]"
      >
        <span className="font-mono text-[11px] uppercase tracking-[1.5px] text-text-primary/45">
          Group {group.group}
        </span>
        {detail !== "full" && (
          <span className="font-mono text-[10px] uppercase tracking-wide text-text-primary/25">
            Pts
          </span>
        )}
      </Link>

      {detail === "full" && (
        <div className="flex items-center gap-1.5 border-b border-text-primary/[0.04] px-2 py-1">
          <span className="shrink-0" style={{ width: 14 }} />
          <span className="shrink-0" style={{ width: cfg.badgePx }} />
          <span className="min-w-0 flex-1" />
          <HeaderCell label="P" cfg={cfg} />
          <HeaderCell label="W" cfg={cfg} />
          <HeaderCell label="D" cfg={cfg} />
          <HeaderCell label="L" cfg={cfg} />
          <HeaderCell label="GD" cfg={cfg} />
          <HeaderCell label="Pts" cfg={cfg} />
        </div>
      )}

      <div className="divide-y divide-text-primary/[0.04]">
        {group.rows.map((r) => (
          <Row key={r.teamId} row={r} cfg={cfg} />
        ))}
      </div>
    </div>
  );
}
