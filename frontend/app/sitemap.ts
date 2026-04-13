import type { MetadataRoute } from "next";
import { getAllPlayerSlugs } from "@/lib/queries/player";
import { getAllTeamSlugs } from "@/lib/queries/team";
import { getAllMatchSlugs } from "@/lib/queries/match";

const BASE = "https://www.flickstat.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Fetch all slugs in parallel
  const [playerSlugs, teamSlugs, matchSlugs] = await Promise.all([
    getAllPlayerSlugs(),
    getAllTeamSlugs(),
    getAllMatchSlugs(),
  ]);

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: BASE,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${BASE}/matches`,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${BASE}/leagues`,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${BASE}/search`,
      changeFrequency: "weekly",
      priority: 0.6,
    },
    {
      url: `${BASE}/about`,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  // Player pages
  const playerPages: MetadataRoute.Sitemap = playerSlugs.map((slug) => ({
    url: `${BASE}/player/${slug}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  // Team pages
  const teamPages: MetadataRoute.Sitemap = teamSlugs.map((slug) => ({
    url: `${BASE}/team/${slug}`,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  // Match pages
  const matchPages: MetadataRoute.Sitemap = matchSlugs.map((slug) => ({
    url: `${BASE}/match/${slug}`,
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));

  return [...staticPages, ...teamPages, ...playerPages, ...matchPages];
}
