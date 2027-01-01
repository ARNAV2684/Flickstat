import { checkKey, keyFromRequest } from "@/lib/viz/keys";
import { apiJson } from "@/lib/viz/common";
import { jsonError } from "@/lib/viz/serve";
import { fplData } from "@/lib/viz/fpl-data";

/* GET /v1/fpl/{injuries|price_changes|fixtures|set_pieces}

   FPL numbers rather than pictures (lib/viz/fpl-data.ts). Same key and the
   same daily limit as every other call. Filters in the query string:
   position, club, and per tool days + direction (price_changes) or
   gameweeks (fixtures). */

export async function GET(request: Request, ctx: { params: Promise<{ tool: string }> }) {
  const { tool } = await ctx.params;
  const auth = await checkKey(keyFromRequest(request), "api", `fpl:${tool}`);
  if (!auth.ok) return jsonError(auth);

  const sp = new URL(request.url).searchParams;
  const p: Record<string, string | undefined> = {};
  for (const k of ["position", "club", "days", "direction", "gameweeks"]) {
    const v = sp.get(k);
    if (v) p[k] = v.slice(0, 40);
  }
  const result = await fplData(tool, p);
  if (!result.ok) return jsonError(result);
  return apiJson(result.data, { headers: { "Cache-Control": "no-store" } });
}
