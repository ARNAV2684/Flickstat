import { checkKey, keyFromRequest } from "@/lib/viz/keys";
import { jsonError } from "@/lib/viz/serve";
import { resolvePlayers } from "@/lib/viz/resolve";

/* GET /v1/resolve?q=elliot anderson[&type=player]: a name to the slug
   every other endpoint takes, with enough to tell namesakes apart. Ship 1
   serves player cards, so it resolves players. */

export async function GET(request: Request) {
  const auth = await checkKey(keyFromRequest(request), "api", "resolve");
  if (!auth.ok) return jsonError(auth);

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (q.length < 3 || q.length > 60) {
    return jsonError({ status: 400, error: "q must be 3 to 60 characters." });
  }
  return Response.json(
    { query: q, players: await resolvePlayers(q) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
