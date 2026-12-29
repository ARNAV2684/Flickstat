import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { HEATMAP_FILTERS, HEATMAP_ZONE_ACTIONS, HEATMAP_ZONES } from "@/lib/viz/player-heatmap";
import { PASS_FILTERS, PASS_ZONE_OUTCOMES, PASS_ZONES } from "@/lib/viz/player-pass-map";
import { VIZ_REGISTRY } from "@/lib/viz/registry";
import { checkKey, hashKey } from "@/lib/viz/keys";
import { resolvePlayers } from "@/lib/viz/resolve";
import { loadViz, parseSize, renderOrigin, vizPng } from "@/lib/viz/serve";
import { createAdminClient } from "@/lib/supabase/admin";

/* ═══════════════════════════════════════════════════════════
   The Flickstat MCP connector: api.flickstat.com/mcp/{key}
   (proxy.ts rewrites it here).

   A creator pastes that URL into Claude, ChatGPT, Cursor or any MCP client
   and asks in plain words: "Elliot Anderson's heatmap, passes only". The
   key is in the URL because pasting a URL is the one thing every client
   supports (docs/VIZ_API_MCP_PLAN.md 3.5).

   Tools are the registry's cards plus lookups. A card result is the PNG
   with the flickstat.com mark, a one-line summary and the links.
   ═══════════════════════════════════════════════════════════ */

export const maxDuration = 60;

/** Any live key may talk to the server; only tool calls count against the
 *  daily limit, so a client's handshake and tool listing are free. */
async function keyIsLive(key: string): Promise<boolean> {
  const { data } = await createAdminClient()
    .from("api_keys")
    .select("id")
    .eq("key_hash", hashKey(key))
    .is("revoked_at", null)
    .maybeSingle();
  return !!data;
}

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const fail = (t: string) => ({ content: [{ type: "text" as const, text: t }], isError: true });

function buildHandler(key: string, request: Request) {
  const origin = renderOrigin(request);
  return createMcpHandler(
    (server) => {
      server.registerTool(
        "find_player",
        {
          title: "Find a player",
          description:
            "Look a player up by name. Returns slugs with club and position; pass the slug to a card tool. Use it whenever the user names a player, to get the right one.",
          inputSchema: z.object({ name: z.string().min(3).max(60).describe("The player's name, e.g. Elliot Anderson") }),
        },
        async ({ name }) => {
          const auth = await checkKey(key, "mcp", "find_player");
          if (!auth.ok) return fail(auth.error);
          const players = await resolvePlayers(name);
          if (!players.length) return text(`No player found for "${name}".`);
          return text(players.map((p) => `${p.name} (${[p.team, p.position].filter(Boolean).join(", ")}): slug "${p.slug}"`).join("\n"));
        },
      );

      server.registerTool(
        "list_visualizations",
        {
          title: "List Flickstat cards",
          description: "Every Flickstat card this connector can draw, with its filters.",
          inputSchema: z.object({}),
        },
        async () =>
          text(
            Object.values(VIZ_REGISTRY)
              .map(
                (s) =>
                  `${s.id} (${s.entity}): ${s.description}\n` +
                  s.params.map((p) => `  - ${p.name}: ${p.description}${p.values ? ` Values: ${p.values.join(", ")}.` : ""} Default: ${p.default}.`).join("\n"),
              )
              .join("\n\n"),
          ),
      );

      server.registerTool(
        "get_options",
        {
          title: "Filter values for a card",
          description:
            "The values a card's filters accept for one player: his seasons, his matches (match slugs), the zones with data. Give a match (or a zone) to list the single passes or touches the card draws, each with the id the pass / touch filter takes, minute, type, outcome and receiver.",
          inputSchema: z.object({
            card: z.enum(Object.keys(VIZ_REGISTRY) as [string, ...string[]]),
            player: z.string().describe("Player slug from find_player"),
            season: z.string().optional().describe("Season start year, e.g. 2026"),
            match: z.string().optional().describe("A match slug, to list that match's passes"),
            filter: z.string().optional().describe("The card's filter, e.g. key or progressive"),
            zone: z.string().optional().describe("A zone, to list what that zone holds"),
          }),
        },
        async ({ card, player, ...rest }) => {
          const auth = await checkKey(key, "mcp", `options:${card}`);
          if (!auth.ok) return fail(auth.error);
          const loaded = await loadViz(card, player, rest);
          if (!loaded.ok) return fail(loaded.error);
          return text(JSON.stringify(loaded.data.data.options, null, 2));
        },
      );

      server.registerTool(
        "player_heatmap",
        {
          title: "Player heatmap",
          description:
            "Draw a player's Flickstat heatmap, as on flickstat.com: where he touches the ball, over a 6 x 3 zone grid with each zone's share. Filters are the card's own. Returns the image with the flickstat.com mark, a summary and links.",
          inputSchema: z.object({
            player: z.string().describe("Player slug from find_player"),
            season: z.string().optional().describe("Season start year, e.g. 2026 for 2026/27. Default: his latest season."),
            filter: z.enum(HEATMAP_FILTERS).optional().describe("Touch type. Default: all."),
            match: z.string().optional().describe("One of his matches by match slug (from get_options), or all. Default: all."),
            zone: z.enum(HEATMAP_ZONES as [string, ...string[]]).optional().describe("Open one zone, as clicking it on the site does."),
            zone_action: z
              .enum(HEATMAP_ZONE_ACTIONS)
              .optional()
              .describe("Inside the open zone, one action type, as the zone's action chips. Needs zone; shows in the portrait (phone) layout."),
            touch: z.string().optional().describe("One touch by event id (from get_options with a zone), picked as tapping its dot does."),
            size: z.enum(["wide", "portrait"]).optional().describe("wide for blogs, portrait (1080 wide) for X and Instagram. Default: wide."),
          }),
        },
        async ({ player, size, ...filters }) => {
          const auth = await checkKey(key, "mcp", "player-heatmap");
          if (!auth.ok) return fail(auth.error);
          const loaded = await loadViz("player-heatmap", player, filters);
          if (!loaded.ok) return fail(loaded.error);
          try {
            const { png } = await vizPng(loaded.data, parseSize(size), origin);
            const r = loaded.data.response;
            return {
              content: [
                { type: "image" as const, data: png.toString("base64"), mimeType: "image/png" },
                {
                  type: "text" as const,
                  text: `${r.summary.text}\n\nImage: ${r.image_url}\nEmbed: ${r.embed_url}\nOn Flickstat: ${r.page_url}`,
                },
              ],
            };
          } catch (e) {
            console.error("mcp render failed", player, e);
            return fail("The image could not be drawn right now. Please try again.");
          }
        },
      );

      server.registerTool(
        "player_pass_map",
        {
          title: "Player pass map",
          description:
            "Draw a player's Flickstat pass map, as on flickstat.com: zone-to-zone pass flow, or every pass in an opened zone, by type, for a season or one match, down to ONE pass (use get_options with a match to find its id). Returns the image with the flickstat.com mark, a summary and links.",
          inputSchema: z.object({
            player: z.string().describe("Player slug from find_player"),
            season: z.string().optional().describe("Season start year, e.g. 2026 for 2026/27. Default: his latest season."),
            filter: z.enum(PASS_FILTERS).optional().describe("Pass type, as the card's chips. Default: all."),
            match: z.string().optional().describe("One of his matches by match slug (from get_options), or all."),
            zone: z.enum(PASS_ZONES as [string, ...string[]]).optional().describe("Open the zone the passes start in, as clicking it does."),
            zone_outcome: z.enum(PASS_ZONE_OUTCOMES).optional().describe("Inside an open zone: all, completed or unsuccessful. Wide size only."),
            zones: z.enum(["on", "off"]).optional().describe("off draws every pass instead of zone flow. Wide size only."),
            pass: z.string().optional().describe("ONE pass by event id (from get_options with a match): highlighted with its detail panel."),
            size: z.enum(["wide", "portrait"]).optional().describe("wide for blogs, portrait (1080 wide) for X and Instagram. Default: wide."),
          }),
        },
        async ({ player, size, ...filters }) => {
          const auth = await checkKey(key, "mcp", "player-pass-map");
          if (!auth.ok) return fail(auth.error);
          const loaded = await loadViz("player-pass-map", player, filters);
          if (!loaded.ok) return fail(loaded.error);
          try {
            const { png } = await vizPng(loaded.data, parseSize(size), origin);
            const r = loaded.data.response;
            return {
              content: [
                { type: "image" as const, data: png.toString("base64"), mimeType: "image/png" },
                { type: "text" as const, text: `${r.summary.text}\n\nImage: ${r.image_url}\nEmbed: ${r.embed_url}\nOn Flickstat: ${r.page_url}` },
              ],
            };
          } catch (e) {
            console.error("mcp render failed", player, e);
            return fail("The image could not be drawn right now. Please try again.");
          }
        },
      );
    },
    { serverInfo: { name: "flickstat", version: "1.0.0" } },
  );
}

async function handle(request: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  if (!key.startsWith("fs_") || !(await keyIsLive(key))) {
    return Response.json(
      { error: "This connector URL has no valid key. Get yours at https://www.flickstat.com/account." },
      { status: 401 },
    );
  }
  return buildHandler(key, request)(request);
}

export { handle as GET, handle as POST, handle as DELETE };
