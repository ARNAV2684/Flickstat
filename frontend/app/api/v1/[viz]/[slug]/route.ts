import { checkKey, keyFromRequest } from "@/lib/viz/keys";
import { apiJson } from "@/lib/viz/common";
import { jsonError, loadViz, parseSize, renderOrigin, vizPng } from "@/lib/viz/serve";
import { cleanParams, getViz } from "@/lib/viz/registry";
import { verifyImage } from "@/lib/viz/sign";

/* ═══════════════════════════════════════════════════════════
   GET /v1/{viz}/{slug}         the card's summary + links (JSON)
   GET /v1/{viz}/{slug}.png     the card itself, flickstat.com on it

   Served at api.flickstat.com/v1/... (proxy.ts rewrites it here). The
   query string is the card's own filters; ?size=wide|portrait for images.

   The key goes in the Authorization header. An image link from the API
   carries &sig= instead: it opens that one image, with exactly those
   filters, without a key (lib/viz/sign.ts).
   ═══════════════════════════════════════════════════════════ */

export const maxDuration = 60;

export async function GET(request: Request, ctx: { params: Promise<{ viz: string; slug: string }> }) {
  const { viz, slug: rawSlug } = await ctx.params;
  const wantsPng = rawSlug.endsWith(".png");
  const slug = wantsPng ? rawSlug.slice(0, -4) : rawSlug;
  const sp = new URL(request.url).searchParams;

  // A signed image link is a capability for one image: no key, not counted.
  const spec = getViz(viz);
  const signed =
    wantsPng && !!spec && verifyImage(viz, slug, cleanParams(spec, sp), sp.get("sig"));
  if (!signed) {
    const auth = await checkKey(keyFromRequest(request), wantsPng ? "image" : "api", viz);
    if (!auth.ok) return jsonError(auth);
  }

  const loaded = await loadViz(viz, slug, sp);
  if (!loaded.ok) return jsonError(loaded);

  if (!wantsPng) {
    return apiJson(loaded.data.response, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const { png, cached } = await vizPng(loaded.data, parseSize(sp.get("size")), renderOrigin(request));
    return new Response(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `inline; filename="flickstat-${viz}-${slug}.png"`,
        // A keyed request: private, the browser may keep it but no shared
        // cache may, or the next request would get it without a key check.
        // A signed link can only ever be this image, so a CDN may hold it,
        // which also absorbs a link shared widely.
        "Cache-Control": signed ? "public, max-age=3600, s-maxage=86400" : "private, max-age=3600",
        "X-Flickstat-Render": cached ? "cache" : "fresh",
      },
    });
  } catch (e) {
    console.error("viz render failed", viz, slug, e);
    return jsonError({ status: 502, error: "The image could not be drawn right now. Please try again." });
  }
}
