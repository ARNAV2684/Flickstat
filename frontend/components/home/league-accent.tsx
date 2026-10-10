/**
 * The two marks used to signal "this section is scoped to the active
 * league" without ever putting league colour on a number, a name, or a CTA.
 * League colour is chrome, not content — see frontend/CLAUDE.md's brand rule.
 *
 * Both resolve `--league-primary` / `--league-hairline` from whichever
 * `.league-<slug>` scope wraps them (globals.css:463-585). Outside a scope —
 * a competition with no crest artwork yet, or a component rendered
 * standalone — the `:root` fallback resolves them to the FlickStat accent,
 * so nothing breaks; it just isn't themed.
 *
 * Deliberately not folded into one shared "SectionHeading" component: the
 * seven sections that use these (Top Performers, Table, Grades, Season
 * Tiers, Golden Boot, xG Performance, Season Comparison) each already have
 * their own header markup — different font sizes, different sibling
 * elements (scope notes, league badges, tabs). Two two-line primitives compose
 * into that existing markup; one opinionated header component would have
 * fought all seven layouts instead.
 */

/** A 2×15px tick before a section label. Inline-flex so it sits on the
 *  text's baseline without needing the parent to be a flex row itself. */
export function LeagueTick() {
  return (
    <span
      aria-hidden="true"
      className="inline-block w-0.5 h-[15px] shrink-0 rounded-full bg-league-primary align-middle -translate-y-px"
    />
  );
}

/** A hairline that fades out left-to-right, dropped between a section's
 *  title row and its content. Only used where nothing already sits there —
 *  see golden-boot-race.tsx / xg-splits.tsx, which retint an existing
 *  border instead so this doesn't double up into two adjacent lines. */
export function LeagueRule({ className = "mb-3" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`h-px bg-gradient-to-r from-(--league-hairline) to-transparent ${className}`}
    />
  );
}

/**
 * The small scope caption beside a section's title -- the gameweek window,
 * the season label, whatever that section wants to qualify itself with.
 *
 * Moved here from components/ui/league-filter.tsx when the per-section league
 * filters were removed in favour of one hub switcher. It used to render
 * "Sample data" for any league without a real ingest; only leagues with real
 * data are offered now, so with nothing to say it renders nothing.
 */
export function ScopeNote({
  liveLabel,
  className = "",
}: {
  /** Caption for this section, e.g. a gameweek window. Nothing renders without it. */
  liveLabel?: string | null;
  className?: string;
}) {
  if (!liveLabel) return null;
  return (
    <p
      className={`font-mono text-[12px] whitespace-nowrap text-text-primary/20 ${className}`}
    >
      {liveLabel}
    </p>
  );
}
