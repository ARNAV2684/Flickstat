import { checkKey, keyFromRequest } from "@/lib/viz/keys";
import { jsonError, loadViz } from "@/lib/viz/serve";

/* GET /v1/options/{viz}/{slug}: every value each of the card's filters
   accepts for this entity (his seasons, his matches, ...). The values the
   card shows on the site, and no others. */

export async function GET(request: Request, ctx: { params: Promise<{ viz: string; slug: string }> }) {
  const { viz, slug } = await ctx.params;
  const auth = await checkKey(keyFromRequest(request), "api", `options:${viz}`);
  if (!auth.ok) return jsonError(auth);

  const sp = new URL(request.url).searchParams;
  const loaded = await loadViz(viz, slug, sp.has("season") ? { season: sp.get("season")! } : {});
  if (!loaded.ok) return jsonError(loaded);

  return Response.json(
    { viz, slug, options: loaded.data.data.options },
    { headers: { "Cache-Control": "no-store" } },
  );
}
