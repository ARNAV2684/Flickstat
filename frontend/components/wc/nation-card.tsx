import Image from "next/image";
import Link from "next/link";
import { WC_THEME, wcTeamHref } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";

/**
 * One nation tile in the `/worldcup/teams` directory grid. EPL-craft surface
 * (ultra-subtle white-alpha card) lit by the nation's primary colour: a thin
 * top accent bar + a faint radial wash behind the badge. Dark DB colours (USA
 * navy etc.) are lifted via lightenIfVisible so they stay legible on the dark
 * base; the ~16 nations with no DB colour fall back to WC_THEME.neutralAccent.
 *
 * Clicks through to the nation page (`/worldcup/team/[slug]`, Vedant's scope —
 * 404s until those exist, like the hub's nation rows today).
 */
export interface NationCardData {
  country_name: string;
  /** Spaces; hyphenated for the URL by wcTeamHref. */
  normalized_name: string;
  fifa_code: string | null;
  colour_primary: string | null;
  badge_url: string | null;
  /** A–L, attached when flattening the groups. */
  group_label: string;
}

export function NationCard({ nation }: { nation: NationCardData }) {
  const accent = nation.colour_primary
    ? lightenIfVisible(nation.colour_primary)
    : WC_THEME.neutralAccent;

  return (
    <Link
      href={wcTeamHref(nation.normalized_name)}
      className="group relative flex cursor-pointer flex-col items-center gap-3 overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.04] bg-text-primary/[0.018] px-4 py-5 transition-colors hover:bg-text-primary/[0.03]"
    >
      {/* Top accent bar in the nation colour */}
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{ background: accent }}
      />
      {/* Faint colour wash behind the badge */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-24"
        style={{
          background: `radial-gradient(ellipse 60% 100% at 50% 0%, ${accent}14, transparent 70%)`,
        }}
      />

      {nation.badge_url ? (
        <Image
          src={nation.badge_url}
          alt={nation.country_name}
          width={48}
          height={48}
          className="relative h-12 w-12 shrink-0 object-contain"
        />
      ) : (
        <span className="relative h-12 w-12 shrink-0 rounded-full bg-text-primary/10" />
      )}

      <span className="relative min-h-[2.5em] text-center text-[14px] font-semibold leading-tight text-text-primary/90">
        {nation.country_name}
      </span>

      <span className="relative flex items-center gap-1.5 font-mono text-[11px] tracking-wide text-text-primary/35">
        {nation.fifa_code && <span>{nation.fifa_code}</span>}
        {nation.fifa_code && <span className="text-text-primary/15">·</span>}
        <span>Group {nation.group_label}</span>
      </span>
    </Link>
  );
}
