import { checkKey, keyFromRequest } from "@/lib/viz/keys";
import { jsonError, loadViz, parseSize, renderOrigin, vizPng } from "@/lib/viz/serve";

/* ═══════════════════════════════════════════════════════════
   GET /v1/{viz}/{slug}         the card's summary + links (JSON)
   GET /v1/{viz}/{slug}.png     the card itself, flickstat.com on it

   Served at api.flickstat.com/v1/... (proxy.ts rewrites it here). The
   query string is the card's own filters; ?size=wide|portrait for images.
   ═══════════════════════════════════════════════════════════ */

export const maxDuration = 60;

export async function GET(request: Request, ctx: { params: Promise<{ viz: string; slug: string }> }) {
  const { viz, slug: rawSlug } = await ctx.params;
  const wantsPng = rawSlug.endsWith(".png");
  const slug = wantsPng ? rawSlug.slice(0, -4) : rawSlug;
  const sp = new URL(request.url).searchParams;

  const auth = await checkKey(keyFromRequest(request), wantsPng ? "image" : "api", viz);
  if (!auth.ok) return jsonError(auth);

  const loaded = await loadViz(viz, slug, sp);
  if (!loaded.ok) return jsonError(loaded);

  if (!wantsPng) {
    return Response.json(loaded.data.response, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const { png, cached } = await vizPng(loaded.data, parseSize(sp.get("size")), renderOrigin(request));
    return new Response(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `inline; filename="flickstat-${viz}-${slug}.png"`,
        // private: the browser may keep it, no shared cache may. A CDN copy
        // would be served to the next request without its key being checked.
        "Cache-Control": "private, max-age=3600",
        "X-Flickstat-Render": cached ? "cache" : "fresh",
      },
    });
  } catch (e) {
    console.error("viz render failed", viz, slug, e);
    return jsonError({ status: 502, error: "The image could not be drawn right now. Please try again." });
  }
}
