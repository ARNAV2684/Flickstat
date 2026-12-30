import "server-only";

import { RENDER_SIZES, SITE_ORIGIN, type RenderSize, type VizResult } from "./common";
import { cleanParams, getViz, vizLinks, type VizSpec, type VizSummary } from "./registry";
import { readCachedRender, renderEmbedPng, renderKey, writeCachedRender } from "./render";
import { signImage } from "./sign";

/** The longest filter value any card takes (a chance id: match slug, minute
 *  and creator slug). Anything longer is refused before it reaches a loader. */
const MAX_PARAM_LENGTH = 160;

/* What the JSON API and the MCP tools both do with a card request. */

export interface VizResponse {
  viz: string;
  slug: string;
  filters: Record<string, unknown>;
  summary: VizSummary;
  image_url: string;
  embed_url: string;
  page_url: string;
  /** The data the card was drawn from, so a caller can render us again. */
  data_version: string;
}

export interface LoadedViz {
  spec: VizSpec<unknown>;
  params: Record<string, string>;
  data: { filters: Record<string, unknown>; dataVersion: string } & Record<string, unknown>;
  response: VizResponse;
}

export async function loadViz(
  vizId: string,
  slug: string,
  raw: URLSearchParams | Record<string, string | undefined>,
): Promise<VizResult<LoadedViz>> {
  const spec = getViz(vizId);
  if (!spec) return { ok: false, status: 404, error: `No card "${vizId}". See /v1/catalog.` };
  if (slug.length > 120) return { ok: false, status: 400, error: "That slug is too long." };
  const params = cleanParams(spec, raw);
  const long = Object.keys(params).find((k) => params[k].length > MAX_PARAM_LENGTH);
  if (long) return { ok: false, status: 400, param: long, error: `${long} is too long.` };
  const result = await spec.load(slug, params);
  if (!result.ok) return result;
  const data = result.data as LoadedViz["data"];
  const links = vizLinks(spec, slug, params, spec.pagePath(slug, data));
  // A link that opens this one image without the caller's key (sign.ts).
  const sig = signImage(spec.id, slug, params);
  links.image_url += `${links.image_url.includes("?") ? "&" : "?"}sig=${sig}`;
  return {
    ok: true,
    data: {
      spec,
      params,
      data,
      response: {
        viz: spec.id,
        slug,
        filters: data.filters,
        summary: spec.summarize(data),
        ...links,
        data_version: data.dataVersion,
      },
    },
  };
}

/** Where the renderer loads the embed from. In production the public site;
 *  locally, the dev server that took the request. */
export function renderOrigin(request: Request): string {
  if (process.env.VIZ_RENDER_ORIGIN) return process.env.VIZ_RENDER_ORIGIN;
  return process.env.VERCEL ? SITE_ORIGIN : new URL(request.url).origin;
}

export function parseSize(raw: string | null | undefined): RenderSize {
  return raw && raw in RENDER_SIZES ? (raw as RenderSize) : "wide";
}

/** The card as a PNG: from the cache when this exact request has been drawn
 *  against this data before, rendered otherwise. */
export async function vizPng(loaded: LoadedViz, size: RenderSize, origin: string): Promise<{ png: Buffer; cached: boolean }> {
  const key = renderKey({
    viz: loaded.spec.id,
    slug: loaded.response.slug,
    params: loaded.params,
    size,
    dataVersion: loaded.data.dataVersion,
  });
  const hit = await readCachedRender(key);
  if (hit) return { png: hit, cached: true };

  const qs = new URLSearchParams({ ...loaded.params, render: "static", size });
  const png = await renderEmbedPng(
    `${origin}/embed/${encodeURIComponent(loaded.spec.id)}/${encodeURIComponent(loaded.response.slug)}?${qs}`,
    size,
  );
  await writeCachedRender(key, png);
  return { png, cached: false };
}

export function jsonError(r: { status: number; error: string; param?: string; allowed?: readonly string[] }) {
  return Response.json(
    { error: r.error, ...(r.param ? { param: r.param, allowed: r.allowed } : {}) },
    { status: r.status, headers: { "Cache-Control": "no-store" } },
  );
}
