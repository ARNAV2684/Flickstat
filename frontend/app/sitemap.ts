import type { MetadataRoute } from "next";
import { getAllPlayerSlugs } from "@/lib/queries/player";
import { getAllTeamSlugs } from "@/lib/queries/team";
import { getAllMatchSlugs } from "@/lib/queries/match";
import { getAllWcPlayerSlugs } from "@/lib/queries/wc/players";
import { getAllWcTeamSlugs } from "@/lib/queries/wc/teams";
import { getCompetitions } from "@/lib/queries/competitions";

const BASE = "https://www.flickstat.com";

// World Cup group letters a–l (12 groups). Routes: /worldcup/group/<letter>.
const WC_GROUP_LETTERS = "abcdefghijkl".split("");
// 104 World Cup matches, addressed by FIFA match number. Routes: /worldcup/match/<n>.
const WC_MATCH_COUNT = 104;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Fetch all slugs in parallel (PL + WC). These are single cached list queries,
  // not per-page renders — cheap even though PL pages now build on-demand.
  const [playerSlugs, teamSlugs, matchSlugs, wcPlayerSlugs, wcTeamSlugs, competitions] =
    await Promise.all([
      getAllPlayerSlugs(),
      getAllTeamSlugs(),
      getAllMatchSlugs(),
      getAllWcPlayerSlugs(),
      getAllWcTeamSlugs(),
      getCompetitions(),
    ]);

  // Competition hubs come from the registry, so a new league is indexed by
  // adding it to public.competitions — not by editing this file. Only
  // competitions with data are listed; an empty hub is not worth crawling.
  const competitionPages: MetadataRoute.Sitemap = competitions
    .filter((c) => c.has_data)
    .map((c) => ({
      url: `${BASE}/leagues/${c.slug}`,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    }));

  // Static pages (/ is the World Cup hub)
  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/matches`, changeFrequency: "daily", priority: 0.9 },
    { url: `${BASE}/leagues`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE}/search`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${BASE}/about`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${BASE}/developers`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${BASE}/fantasy/fpl-price-changes`, changeFrequency: "daily", priority: 0.7 },
    { url: `${BASE}/fantasy/fpl-team-id`, changeFrequency: "yearly", priority: 0.5 },
    // World Cup aggregate pages
    { url: `${BASE}/worldcup/bracket`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/worldcup/teams`, changeFrequency: "monthly", priority: 0.6 },
  ];

  // ── Premier League (archived; pages render on-demand but stay indexed) ──
  const playerPages: MetadataRoute.Sitemap = playerSlugs.map((slug) => ({
    url: `${BASE}/player/${slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));
  const teamPages: MetadataRoute.Sitemap = teamSlugs.map((slug) => ({
    url: `${BASE}/team/${slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));
  const matchPages: MetadataRoute.Sitemap = matchSlugs.map((slug) => ({
    url: `${BASE}/match/${slug}`,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  // ── World Cup 2026 ──
  const wcGroupPages: MetadataRoute.Sitemap = WC_GROUP_LETTERS.map((g) => ({
    url: `${BASE}/worldcup/group/${g}`,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));
  const wcMatchPages: MetadataRoute.Sitemap = Array.from(
    { length: WC_MATCH_COUNT },
    (_, i) => ({
      url: `${BASE}/worldcup/match/${i + 1}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }),
  );
  const wcTeamPages: MetadataRoute.Sitemap = wcTeamSlugs.map((slug) => ({
    url: `${BASE}/worldcup/team/${slug}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));
  const wcPlayerPages: MetadataRoute.Sitemap = wcPlayerSlugs.map((slug) => ({
    url: `${BASE}/worldcup/player/${slug}`,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  return [
    ...staticPages,
    ...competitionPages,
    ...teamPages,
    ...playerPages,
    ...matchPages,
    ...wcGroupPages,
    ...wcMatchPages,
    ...wcTeamPages,
    ...wcPlayerPages,
  ];
}
