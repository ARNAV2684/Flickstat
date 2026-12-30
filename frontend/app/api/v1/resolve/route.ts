import { checkKey, keyFromRequest } from "@/lib/viz/keys";
import { jsonError } from "@/lib/viz/serve";
import { resolvePlayers } from "@/lib/viz/resolve";
import { resolveMatches } from "@/lib/viz/match-common";

/* GET /v1/resolve?q=elliot anderson[&type=player|match]: a name to the
   slug every other endpoint takes, with enough to tell namesakes apart.
   type=match takes team names: "barcelona atletico", "man city v chelsea". */

export async function GET(request: Request) {
  const auth = await checkKey(keyFromRequest(request), "api", "resolve");
  if (!auth.ok) return jsonError(auth);

  const sp = new URL(request.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  if (q.length < 3 || q.length > 60) {
    return jsonError({ status: 400, error: "q must be 3 to 60 characters." });
  }
  const type = sp.get("type") ?? "player";
  if (type !== "player" && type !== "match") return jsonError({ status: 400, error: "type is player or match.", param: "type", allowed: ["player", "match"] });
  return Response.json(
    type === "match" ? { query: q, matches: await resolveMatches(q) } : { query: q, players: await resolvePlayers(q) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
