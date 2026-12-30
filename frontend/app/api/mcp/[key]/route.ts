import { createMcpHandler } from "mcp-handler";
import { z } from "zod";
import { VIZ_REGISTRY, type VizSpec } from "@/lib/viz/registry";
import { checkKey, hashKey } from "@/lib/viz/keys";
import { resolvePlayers } from "@/lib/viz/resolve";
import { resolveMatches } from "@/lib/viz/match-common";
import { resolveTeams } from "@/lib/viz/team-common";
import { loadViz, parseSize, renderOrigin, vizPng } from "@/lib/viz/serve";
import { createAdminClient } from "@/lib/supabase/admin";

/* ═══════════════════════════════════════════════════════════
   The Flickstat MCP connector: api.flickstat.com/mcp/{key}
   (proxy.ts rewrites it here).

   A creator pastes that URL into Claude, ChatGPT, Cursor or any MCP client
   and asks in plain words: "Elliot Anderson's heatmap, passes only". The
   key is in the URL because pasting a URL is the one thing every client
   supports (docs/VIZ_API_MCP_PLAN.md 3.5).

   One tool per registry card, its input schema built from the card's
   declared filters, so a card added to the registry appears here with the
   same parameters as the API. Plus lookups. A card result is the PNG with
   the flickstat.com mark, a one-line summary and the links.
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

const ENTITY_ARG = {
  player: "Player slug from find_player",
  team: "Team slug from find_team",
  match: "Match slug from find_match",
} as const;

/** player-pass-map -> player_pass_map */
const toolName = (id: string) => id.replace(/-/g, "_");

/** The card's filters as a zod schema: an enum where the card has fixed
 *  values, a string where they depend on the data (listed by get_options). */
function cardSchema(spec: VizSpec<unknown>) {
  const shape: Record<string, z.ZodType> = {
    [spec.entity]: z.string().min(1).max(120).describe(ENTITY_ARG[spec.entity]),
    size: z.enum(["wide", "portrait"]).optional().describe("wide for blogs, portrait (1080 wide) for X and Instagram. Default: wide."),
  };
  for (const p of spec.params) {
    const base = p.values?.length ? z.enum(p.values as [string, ...string[]]) : z.string().max(120);
    shape[p.name] = base.optional().describe(`${p.description} Default: ${p.default}.`);
  }
  return z.object(shape);
}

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
        "find_match",
        {
          title: "Find a match",
          description:
            "Look a club match up by team names, e.g. \"Barcelona Atletico\" or \"Man City v Chelsea\". Returns match slugs, newest first, with the score and date; pass the slug to a match card tool.",
          inputSchema: z.object({ teams: z.string().min(3).max(60).describe("One or two team names") }),
        },
        async ({ teams }) => {
          const auth = await checkKey(key, "mcp", "find_match");
          if (!auth.ok) return fail(auth.error);
          const matches = await resolveMatches(teams);
          if (!matches.length) return text(`No match found for "${teams}".`);
          return text(matches.map((m) => `${m.match} (${m.date}, ${m.competition ?? ""}): slug "${m.slug}"`).join("\n"));
        },
      );

      server.registerTool(
        "find_team",
        {
          title: "Find a team",
          description: "Look a club up by name, e.g. \"Barcelona\" or \"Man City\". Returns team slugs with their league; pass the slug to a team card tool.",
          inputSchema: z.object({ name: z.string().min(3).max(60).describe("The club's name") }),
        },
        async ({ name }) => {
          const auth = await checkKey(key, "mcp", "find_team");
          if (!auth.ok) return fail(auth.error);
          const teams = await resolveTeams(name);
          if (!teams.length) return text(`No team found for "${name}".`);
          return text(teams.map((t) => `${t.name} (${t.league ?? ""}): slug "${t.slug}"`).join("\n"));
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
                  `${toolName(s.id)} (${s.entity}): ${s.description}\n` +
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
            "The values a card's filters accept for one player: his seasons, his matches (match slugs), the zones and outcomes he has. Give a match (or a zone) to list the single passes, touches, actions or shots the card draws, each with the id its single-event filter takes, plus minute, type and outcome.",
          inputSchema: z.object({
            card: z.enum(Object.keys(VIZ_REGISTRY) as [string, ...string[]]),
            player: z.string().max(120).optional().describe("Player slug from find_player (player cards)"),
            match_slug: z.string().max(120).optional().describe("Match slug from find_match (match cards)"),
            team_slug: z.string().max(120).optional().describe("Team slug from find_team (team cards)"),
            side: z.enum(["home", "away"]).optional().describe("Match cards: which team"),
            season: z.string().max(10).optional().describe("Season start year, e.g. 2026"),
            match: z.string().max(120).optional().describe("A match slug, to list that match's single events"),
            filter: z.string().max(40).optional().describe("The card's filter, e.g. key or progressive"),
            type: z.string().max(40).optional().describe("The card's type filter (defensive map)"),
            zone: z.string().max(40).optional().describe("A zone, to list what that zone holds"),
          }),
        },
        async ({ card, player, match_slug, team_slug, ...rest }) => {
          const auth = await checkKey(key, "mcp", `options:${card}`);
          if (!auth.ok) return fail(auth.error);
          const entity = VIZ_REGISTRY[card].entity;
          const slug = entity === "match" ? match_slug : entity === "team" ? team_slug : player;
          if (!slug) return fail(`Give the ${entity === "match" ? "match_slug" : entity === "team" ? "team_slug" : "player"}.`);
          const loaded = await loadViz(card, slug, rest);
          if (!loaded.ok) return fail(loaded.error);
          return text(JSON.stringify(loaded.data.data.options, null, 2));
        },
      );

      for (const spec of Object.values(VIZ_REGISTRY)) {
        server.registerTool(
          toolName(spec.id),
          {
            title: spec.title,
            description: `Draw ${spec.title.toLowerCase()} exactly as on flickstat.com: ${spec.description} Filters are the card's own. Returns the image with the flickstat.com mark, a summary and links.`,
            inputSchema: cardSchema(spec),
          },
          async (input: Record<string, unknown>) => {
            const auth = await checkKey(key, "mcp", spec.id);
            if (!auth.ok) return fail(auth.error);
            // The schema above makes every value a string (or absent).
            const args = input as Record<string, string | undefined>;
            const { [spec.entity]: slug, size, ...filters } = args;
            if (!slug) return fail(`Give the ${spec.entity}.`);
            const loaded = await loadViz(spec.id, slug, filters);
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
              console.error("mcp render failed", spec.id, slug, e);
              return fail("The image could not be drawn right now. Please try again.");
            }
          },
        );
      }
    },
    { serverInfo: { name: "flickstat", version: "1.0.0" } },
  );
}

async function handle(request: Request, ctx: { params: Promise<{ key: string }> }) {
  const { key } = await ctx.params;
  if (!/^fs_[A-Za-z0-9_-]{20,80}$/.test(key) || !(await keyIsLive(key))) {
    return Response.json(
      { error: "This connector URL has no valid key. Get yours at https://www.flickstat.com/account." },
      { status: 401 },
    );
  }
  return buildHandler(key, request)(request);
}

export { handle as GET, handle as POST, handle as DELETE };
