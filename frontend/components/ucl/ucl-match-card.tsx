import Image from "next/image";
import Link from "next/link";
import type { UclFixture } from "@/types/ucl";

/**
 * Compact fixture/result card for the UCL bracket landing page.
 * Renders score for finished matches, kickoff time for upcoming
 * ones, and links through to the per-match page when there's data
 * to render.
 */

interface Props {
  fixture: UclFixture;
  season: string;          // e.g. "2025-26"
}

function formatKickoff(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
  ];
  const date = `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${date} · ${hh}:${mm}`;
}

function TeamRow({
  name,
  badge,
  score,
  bold,
}: {
  name: string | null;
  badge: string | null;
  score: number | null;
  bold: boolean;
}) {
  return (
    <div className={`flex items-center gap-2.5 ${bold ? "text-text-primary" : "text-text-primary/85"}`}>
      <div className="size-6 shrink-0">
        {badge ? (
          <Image src={badge} alt={name ?? ""} width={24} height={24} unoptimized className="object-contain" />
        ) : (
          <div className="size-6 rounded-full bg-text-primary/10" />
        )}
      </div>
      <span className={`truncate ${bold ? "text-label-medium" : "text-body-medium"}`}>{name ?? "—"}</span>
      <span className={`ml-auto text-stat-small ${bold ? "" : "font-normal"}`}>
        {score !== null ? score : ""}
      </span>
    </div>
  );
}

export function UclMatchCard({ fixture, season }: Props) {
  const finished = fixture.status === "finished";
  const live     = fixture.status === "inprogress";
  const homeWon  = finished && (fixture.home_score ?? 0) >  (fixture.away_score ?? 0);
  const awayWon  = finished && (fixture.away_score ?? 0) >  (fixture.home_score ?? 0);

  const inner = (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#0a1f4d] via-[#091641] to-[#050b22] p-4 ring-1 ring-text-primary/10 transition hover:ring-text-primary/30">
      <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_50%_-20%,rgba(var(--fs-ink-rgb),0.4),transparent_50%)]" />
      <div className="relative space-y-2">
        <TeamRow
          name={fixture.home_team}
          badge={fixture.home_badge_url}
          score={fixture.home_score}
          bold={homeWon}
        />
        <TeamRow
          name={fixture.away_team}
          badge={fixture.away_badge_url}
          score={fixture.away_score}
          bold={awayWon}
        />
        <div className="pt-1.5 text-eyebrow text-text-primary/50">
          {finished ? (
            <span>FT{fixture.period && fixture.period !== "FT" ? ` · ${fixture.period}` : ""}</span>
          ) : live ? (
            <span className="text-amber-300">Live</span>
          ) : (
            <span>{formatKickoff(fixture.event_date)}</span>
          )}
        </div>
      </div>
    </div>
  );

  // Always link — even pre-match the per-match page renders the
  // header + lineup if it's announced.
  return (
    <Link
      href={`/ucl/${season}/match/${fixture.bsd_event_id}`}
      className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary/40 rounded-xl"
    >
      {inner}
    </Link>
  );
}
