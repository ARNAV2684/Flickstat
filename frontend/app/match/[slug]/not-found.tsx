import Link from "next/link";

export default function MatchNotFound() {
  return (
    <div className="min-h-screen relative">
      <div className="relative max-w-lg md:max-w-3xl lg:max-w-4xl mx-auto px-4 md:px-8 py-4">
        {/* Back link */}
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-text-muted text-sm mb-4 hover:text-orange-500 transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="shrink-0">
            <path
              d="M10 12L6 8L10 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          Back
        </Link>

        {/* Not found card */}
        <div className="rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] overflow-hidden relative mt-8">
          {/* Glass sheen */}
          <div className="absolute top-0 left-0 right-1/2 bottom-1/2 bg-gradient-to-br from-text-primary/[0.012] to-transparent pointer-events-none rounded-tl-[var(--radius-card)]" />

          <div className="relative px-6 py-16 text-center">
            {/* Pitch icon */}
            <div className="mx-auto mb-6 w-16 h-16 rounded-full bg-text-primary/[0.03] border border-text-primary/[0.06] flex items-center justify-center">
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                {/* Simplified whistle / pitch icon */}
                <rect x="3" y="6" width="22" height="16" rx="2" stroke="rgba(var(--fs-ink-rgb),0.12)" strokeWidth="1.2" fill="none" />
                <line x1="14" y1="6" x2="14" y2="22" stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth="0.8" />
                <circle cx="14" cy="14" r="3.5" stroke="rgba(var(--fs-ink-rgb),0.08)" strokeWidth="0.8" fill="none" />
              </svg>
            </div>

            <p className="font-mono text-[10px] uppercase tracking-[3px] text-text-primary/[0.1] mb-3">
              Match Not Found
            </p>
            <h1 className="text-[22px] font-extrabold tracking-tight text-text-primary/70 mb-2">
              Full-time whistle... but no match here
            </h1>
            <p className="text-[12px] text-text-primary/25 max-w-[280px] mx-auto leading-relaxed mb-8">
              This match doesn&apos;t exist in our records, or the URL may be incorrect. Check the fixture list and try again.
            </p>

            <Link
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-text-primary/[0.04] border border-text-primary/[0.08] text-text-primary/50 text-[11px] font-bold hover:bg-text-primary/[0.06] hover:text-text-primary/70 transition-all"
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
                <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Back to Fixtures
            </Link>
          </div>

          {/* Bottom accent */}
          <div className="h-[2px] bg-gradient-to-r from-transparent via-text-primary/[0.04] to-transparent" />
        </div>
      </div>
    </div>
  );
}
