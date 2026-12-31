import { VIZ_REGISTRY } from "@/lib/viz/registry";
import { apiJson } from "@/lib/viz/common";
import { RENDER_SIZES } from "@/lib/viz/common";
import { DAILY_LIMIT } from "@/lib/viz/keys";

/* GET /v1/catalog: every card the API serves, with its filters. Generated
   from the registry, so it cannot drift from what the endpoints accept.
   No key needed: it is the documentation. */

export function GET() {
  return apiJson(
    {
      cards: Object.values(VIZ_REGISTRY).map((s) => ({
        id: s.id,
        entity: s.entity,
        title: s.title,
        description: s.description,
        filters: s.params,
        endpoints: {
          json: `/v1/${s.id}/{slug}`,
          image: `/v1/${s.id}/{slug}.png`,
          options: `/v1/options/${s.id}/{slug}`,
          embed: `https://www.flickstat.com/embed/${s.id}/{slug}`,
        },
      })),
      image_sizes: Object.keys(RENDER_SIZES),
      fpl_data: {
        description: "FPL numbers rather than pictures, from FPL's own published data. GET /v1/fpl/{tool} with the same key.",
        tools: {
          injuries: { filters: ["position", "club"] },
          price_changes: { filters: ["days (1-30, default 7)", "direction (all, rise, fall)", "position", "club"] },
          fixtures: { filters: ["gameweeks (1-8, default 5)", "club"] },
          set_pieces: { filters: ["position", "club"] },
        },
      },
      auth: "Authorization: Bearer <key>. Get a key at https://www.flickstat.com/account. The image_url a card returns is signed: it opens that one image with no key, so it is safe to paste anywhere.",
      daily_limit: DAILY_LIMIT,
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
