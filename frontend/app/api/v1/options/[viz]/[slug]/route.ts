import { checkKey, keyFromRequest } from "@/lib/viz/keys";
import { apiJson } from "@/lib/viz/common";
import { cardOptions, jsonError } from "@/lib/viz/serve";

/* GET /v1/options/{viz}/{slug}: every value each of the card's filters
   accepts for this entity (his seasons, his matches, ...). The values the
   card shows on the site, and no others. */

export async function GET(request: Request, ctx: { params: Promise<{ viz: string; slug: string }> }) {
  const { viz, slug } = await ctx.params;
  const auth = await checkKey(keyFromRequest(request), "api", `options:${viz}`);
  if (!auth.ok) return jsonError(auth);

  // The filters given narrow what the others offer: a season changes his
  // matches, a zone lists its actions and touches, a match or zone lists
  // the single events the card would draw (lib/viz/serve.ts cardOptions).
  const result = await cardOptions(viz, slug, new URL(request.url).searchParams);
  if (!result.ok) return jsonError(result);
  return apiJson(result.data, { headers: { "Cache-Control": "no-store" } });
}
