import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";
import { getCompetitions, type Competition } from "@/lib/queries/competitions";

/**
 * Leagues index.
 *
 * This page used to be a hardcoded list of six cards carrying hand-written
 * status strings — "Coming Q3 2026" for La Liga, "Researching" for European
 * competitions. Those dates were guesses when they were written and had
 * quietly become false: La Liga's squads are being ingested now, and nothing
 * on the page knew.
 *
 * Everything here is read from public.competitions instead. `has_data` is
 * derived in SQL from whether the competition-season actually has matches,
 * so a league lights up the moment its first scrape lands and no one has to
 * remember to flip a boolean. The accent colours and crests come from the
 * same table, which makes this page the one place they're rendered rather
 * than a fourth copy of the registry.
 *
 * Only competitions with data are listed. The page used to carry a "Coming
 * this season" rail for the rest, but those leagues were reachable from the
 * home-page filter and backed by a placeholder generator, so teasing them here
 * pointed at numbers we hadn't measured. The generator is deleted and the rail
 * with it: a competition appears once `has_data` is true, and not before.
 *
 * The two states are deliberately coarse — covered, or not yet. A finer
 * progress readout ("squads in, fixtures pending") would need per-competition
 * coverage counts that aren't trustworthy yet: team_competition_seasons still
 * carries relegated clubs for EPL 2026/27. Better a vague truth than a
 * precise fiction, which is what the old page was.
 */

export const metadata: Metadata = {
  title: "FlickStat — Premier League & La Liga Analytics",
  description:
    "Shot maps, xG, heatmaps, Flickstat Grades and match analysis for the Premier League and La Liga.",
  openGraph: {
    title: "FlickStat — Premier League & La Liga Analytics",
    description:
      "Shot maps, xG, heatmaps, Flickstat Grades and match analysis for the Premier League and La Liga.",
    type: "website",
  },
};

export default async function HomePage() {
  const competitions = await getCompetitions();
  const live = competitions.filter((c) => c.has_data);

  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-3xl mx-auto px-4 md:px-8 py-5">
      <div className="text-center mb-6">
        <h1 className="text-[18px] font-black tracking-tight text-text-primary/90 mb-0.5">
          Leagues
        </h1>
        <p className="text-[12px] text-text-primary/30 font-medium">
          {live.length > 0
            ? `${live.length} covered · more on the way`
            : "Coverage expanding across Europe."}
        </p>
      </div>

      {live.length > 0 && (
        <>
          <SectionLabel>Covered</SectionLabel>
          <div className="space-y-2.5 mb-6">
            {live.map((c) => (
              <LeagueCard key={c.code} competition={c} />
            ))}
          </div>
        </>
      )}

      {competitions.length === 0 && (
        <p className="text-[13px] text-text-primary/30 text-center py-10">
          League list unavailable right now.
        </p>
      )}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-mono text-[11px] uppercase tracking-[2.5px] text-text-primary/[0.13] mb-3">
      {children}
    </p>
  );
}

function LeagueCard({ competition: c }: { competition: Competition }) {
  const accent = c.colour_primary ?? "#818CF8";

  const card = (
    <div
      className={[
        "rounded-[var(--radius-card)] border border-text-primary/[0.04]",
        "bg-text-primary/[0.018] px-4 py-3.5 transition-colors",
        c.has_data ? "hover:bg-text-primary/[0.035]" : "",
      ].join(" ")}
      style={{ borderLeft: `3px solid ${accent}${c.has_data ? "" : "30"}` }}
    >
      <div className="flex items-center gap-3">
        <Crest competition={c} accent={accent} />

        <div className="flex-1 min-w-0">
          <p
            className={[
              "text-[14px] font-bold truncate",
              c.has_data ? "text-text-primary/85" : "text-text-primary/70",
            ].join(" ")}
          >
            {c.name}
          </p>
          <p className="text-[12px] text-text-primary/30 mt-0.5">
            {c.has_data
              ? `${c.current_season_label ?? ""} · ${c.match_count} matches`
              : c.country ??
                (c.kind === "continental_club" ? "Europe" : "")}
          </p>
        </div>

        <span
          className="font-mono text-[11px] font-semibold shrink-0 px-2 py-1 rounded-md"
          style={{
            color: c.has_data ? `${accent}` : `${accent}99`,
            background: `${accent}${c.has_data ? "1F" : "12"}`,
          }}
        >
          {c.has_data ? "View" : "Soon"}
        </span>
      </div>
    </div>
  );

  // Only a competition with data gets a link. A card that routes to an empty
  // hub is worse than one that plainly says it isn't ready.
  return c.has_data ? (
    <Link href={`/leagues/${c.slug}`} className="block">
      {card}
    </Link>
  ) : (
    card
  );
}

/**
 * League crest, falling back to a tinted monogram. The UCL has no crest in
 * the repo, and a broken <img> reads as a bug rather than a gap.
 */
function Crest({
  competition: c,
  accent,
}: {
  competition: Competition;
  accent: string;
}) {
  if (c.badge_url) {
    return (
      <Image
        src={c.badge_url}
        alt=""
        width={24}
        height={24}
        className={[
          "w-6 h-6 object-contain shrink-0",
          c.has_data ? "" : "opacity-40 grayscale",
        ].join(" ")}
      />
    );
  }

  return (
    <div
      className="w-6 h-6 rounded-md shrink-0 flex items-center justify-center"
      style={{ background: `${accent}1F` }}
    >
      <span
        className="font-mono text-[9px] font-bold"
        style={{ color: `${accent}CC` }}
      >
        {c.short_label ?? c.code.slice(0, 3)}
      </span>
    </div>
  );
}
