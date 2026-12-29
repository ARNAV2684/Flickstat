import "server-only";

import { API_ORIGIN, SITE_ORIGIN, type VizResult } from "./common";
import { HEATMAP_FILTERS, HEATMAP_ZONE_ACTIONS, HEATMAP_ZONES, loadPlayerHeatmap, type PlayerHeatmapData } from "./player-heatmap";

/* ═══════════════════════════════════════════════════════════
   VIZ REGISTRY: one entry per card the API serves.

   The embed page, the PNG renderer, the JSON API, the catalog and the MCP
   tools all read this, so a card added here appears everywhere with the
   same parameter names. Ship 1 has one card; the rest follow the same
   shape (docs/VIZ_API_MCP_PLAN.md section 7).
   ═══════════════════════════════════════════════════════════ */

export interface VizParamDoc {
  name: string;
  description: string;
  /** Fixed values; data-dependent ones are listed by /v1/options. */
  values?: readonly string[];
  default: string;
}

export interface VizSummary {
  /** One line an assistant can say about the image. */
  text: string;
  numbers: Record<string, string | number>;
}

export interface VizSpec<T> {
  id: string;
  entity: "player" | "team" | "match";
  title: string;
  description: string;
  params: VizParamDoc[];
  load: (slug: string, params: Record<string, string | undefined>) => Promise<VizResult<T>>;
  summarize: (data: T) => VizSummary;
  /** The page on flickstat.com this card lives on. */
  pagePath: (slug: string, data: T) => string;
}

const playerHeatmap: VizSpec<PlayerHeatmapData> = {
  id: "player-heatmap",
  entity: "player",
  title: "Player heatmap",
  description:
    "Where a player touches the ball: a heat map over a 6 x 3 zone grid with each zone's share of his touches, for a season or one match, by touch type.",
  params: [
    { name: "season", description: "Season start year, as the player page's season switcher (2026 = 2026/27).", default: "his latest season" },
    { name: "filter", description: "Touch type, as the card's chips.", values: HEATMAP_FILTERS, default: "all" },
    { name: "match", description: "One of his matches by match slug (see /v1/options), or all.", default: "all" },
    { name: "zone", description: "Open one zone, as clicking it does.", values: HEATMAP_ZONES, default: "none" },
    {
      name: "zone_action",
      description: "Inside an open zone, one action type, as the zone's action chips (phone layout: size=portrait). Only the actions that zone holds; see /v1/options with a zone.",
      values: HEATMAP_ZONE_ACTIONS,
      default: "all",
    },
  ],
  load: (slug, p) =>
    loadPlayerHeatmap(slug, { season: p.season, filter: p.filter, match: p.match, zone: p.zone, zone_action: p.zone_action }),
  summarize: (d) => {
    const what = d.filters.filter === "all" ? "touches" : `${d.filters.filter} touches`;
    const when = d.filters.match === "all" ? `${d.season.label} ${d.season.competition}` : d.options.match.find((m) => m.value === d.filters.match)?.label ?? d.filters.match;
    return {
      text: `${d.player.name}: ${d.summary.touches} ${what} (excl. corners), ${when}. Main zone ${d.summary.mainZone}, ${d.summary.attackingHalfPct}% in the attacking half, over ${d.summary.matches} match${d.summary.matches === 1 ? "" : "es"}.`,
      numbers: {
        touches: d.summary.touches,
        main_zone: d.summary.mainZone,
        attacking_half_pct: d.summary.attackingHalfPct,
        matches: d.summary.matches,
      },
    };
  },
  pagePath: (slug, d) => `/player/${slug}?season=${d.season.startYear}`,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const VIZ_REGISTRY: Record<string, VizSpec<any>> = {
  [playerHeatmap.id]: playerHeatmap,
};

export function getViz(id: string): VizSpec<unknown> | null {
  return VIZ_REGISTRY[id] ?? null;
}

/** The request's params, filtered to the ones the card declares, in the
 *  card's order. Used for URLs and the render cache key, so the same
 *  request always produces the same URL. */
export function cleanParams(spec: VizSpec<unknown>, raw: URLSearchParams | Record<string, string | undefined>): Record<string, string> {
  const get = (k: string) => (raw instanceof URLSearchParams ? raw.get(k) ?? undefined : raw[k]);
  const out: Record<string, string> = {};
  for (const p of spec.params) {
    const v = get(p.name);
    if (v !== undefined && v !== "") out[p.name] = v;
  }
  return out;
}

export function vizLinks(spec: VizSpec<unknown>, slug: string, params: Record<string, string>, pagePath: string) {
  const qs = new URLSearchParams(params).toString();
  const q = qs ? `?${qs}` : "";
  return {
    image_url: `${API_ORIGIN}/v1/${spec.id}/${slug}.png${q}`,
    embed_url: `${SITE_ORIGIN}/embed/${spec.id}/${slug}${q}`,
    page_url: `${SITE_ORIGIN}${pagePath}${pagePath.includes("?") ? "&" : "?"}utm_source=flickstat-api&utm_medium=${spec.id}`,
  };
}
