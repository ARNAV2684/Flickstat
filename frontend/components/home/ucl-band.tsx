import Link from "next/link";

/**
 * Home-page band linking to the UCL 2025/26 landing page. A slim
 * full-width strip that sits above the existing PL home content.
 * Archival-friendly: when UCL coverage ends, this single import
 * gets removed from app/home-content.tsx and the file deleted.
 */
export function UclBand() {
  return (
    <Link
      href="/ucl/2025-26"
      className="group relative block overflow-hidden rounded-2xl bg-gradient-to-br from-[#0a1f4d] via-[#091641] to-[#050b22] text-text-primary transition hover:ring-2 hover:ring-text-primary/30"
    >
      <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_30%_-10%,rgba(0,120,255,0.6),transparent_55%),radial-gradient(circle_at_75%_-10%,rgba(255,200,0,0.3),transparent_55%)]" />
      <div className="relative flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-text-primary/60 sm:text-xs">
            UEFA Champions League · 2025/26
          </span>
          <span className="text-base font-semibold sm:text-lg">
            Knockout finale, live on FlickStat
          </span>
          <span className="text-xs text-text-primary/65 sm:text-sm">
            Both semis and the final · shot maps, ratings, lineups, timelines
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-text-primary/10 px-3 py-1.5 text-xs font-medium uppercase tracking-wider ring-1 ring-text-primary/20 transition group-hover:bg-text-primary/20">
          View bracket
          <span aria-hidden>→</span>
        </span>
      </div>
    </Link>
  );
}
