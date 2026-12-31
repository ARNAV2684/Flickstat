import { createMcpHandler } from "mcp-handler";
import { apiJson } from "@/lib/viz/common";
import { z } from "zod";
import { VIZ_REGISTRY, type VizSpec } from "@/lib/viz/registry";
import { checkKey, hashKey } from "@/lib/viz/keys";
import { resolvePlayers } from "@/lib/viz/resolve";
import { resolveMatches } from "@/lib/viz/match-common";
import { resolveTeams } from "@/lib/viz/team-common";
import { cardOptions, loadViz, parseSize, renderOrigin, vizPng } from "@/lib/viz/serve";
import { FPL_POSITIONS, fplData, type FplDataTool } from "@/lib/viz/fpl-data";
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
  league: "The league: premier-league",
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
            "Look a club match up by team names, e.g. \"Barcelona Atletico\" or \"Man City v Chelsea\". Returns match slugs with the score and date: played matches first, newest first, then fixtures still to come. Pass the slug to a match card tool, or as the match filter on a player card.",
          inputSchema: z.object({ teams: z.string().min(3).max(60).describe("One or two team names") }),
        },
        async ({ teams }) => {
          const auth = await checkKey(key, "mcp", "find_match");
          if (!auth.ok) return fail(auth.error);
          const matches = await resolveMatches(teams);
          if (!matches.length) {
            return text(
              `No match found for "${teams}". Give one or two club names, e.g. "Barcelona Real Madrid" or "Man City v Chelsea"; one club alone lists its matches. find_team checks a club's name.`,
            );
          }
          return text(
            matches
              .map((m) => `${m.match} (${m.date}, ${m.competition ?? ""}${m.played ? "" : ", not played yet: no cards until it is"}): slug "${m.slug}"`)
              .join("\n"),
          );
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
          title: "Filter values and single events for a card",
          description:
            "What a card's filters accept for one player, match or team (his seasons and matches, the zones, outcomes, creators and bands that have data), plus the card's own summary line. " +
            "Give a match or a zone and it also lists the single events the card draws, each with the id its single-event filter takes: pass (pass map), touch (heatmap), action (defensive map), shot (shot and save maps), chance (chance creation), goal (goal timing). " +
            "Event lists come one match or zone at a time; for a whole season, call the card tool itself without a match, as its image shows every event. " +
            "If a list is empty, `note` says why.",
          inputSchema: z.object({
            card: z.enum(Object.keys(VIZ_REGISTRY) as [string, ...string[]]),
            player: z.string().max(120).optional().describe("Player slug from find_player (player cards)"),
            match_slug: z.string().max(120).optional().describe("Match slug from find_match (match cards)"),
            team_slug: z.string().max(120).optional().describe("Team slug from find_team (team cards)"),
            season: z.string().max(10).optional().describe("Season start year, e.g. 2026"),
            match: z.string().max(120).optional().describe("A match slug, to list that match's single events (player cards)"),
            filter: z.string().max(40).optional().describe("The card's filter chip, e.g. key or progressive"),
            club: z.string().max(80).optional().describe("Player cards: one club, for a player who changed club this season (default: his current club)"),
            zone: z.string().max(60).optional().describe("A zone, to list what that zone holds"),
            filters: z
              .record(z.string().max(40), z.string().max(160))
              .optional()
              .describe("Any other of the card's own filters, by the same names as its tool, to narrow the lists: e.g. {\"creator\": \"elliot-anderson\"} on team_chance_creation, {\"band\": \"45-60\"} on team_goal_timing, {\"type\": \"tackle\"} on player_defensive_map, {\"side\": \"away\"} on match cards."),
          }),
        },
        async ({ card, player, match_slug, team_slug, filters, ...rest }) => {
          const auth = await checkKey(key, "mcp", `options:${card}`);
          if (!auth.ok) return fail(auth.error);
          const entity = VIZ_REGISTRY[card].entity;
          const slug = entity === "league" ? "premier-league" : entity === "match" ? match_slug : entity === "team" ? team_slug : player;
          if (!slug) return fail(`Give the ${entity === "match" ? "match_slug" : entity === "team" ? "team_slug" : "player"}.`);
          const result = await cardOptions(card, slug, { ...(filters ?? {}), ...rest });
          if (!result.ok) return fail(result.error);
          return text(JSON.stringify(result.data, null, 2));
        },
      );

      /* FPL numbers for creators (lib/viz/fpl-data.ts). Lists, not pictures:
         the cards above (player_fpl, fpl_price_board) are the pictures. */
      const fplPosition = z.enum(FPL_POSITIONS).optional().describe("GKP, DEF, MID or FWD");
      const fplClub = z.string().max(40).optional().describe("A club: FPL short name (ARS) or its name");
      const fplTool = (
        name: string,
        tool: FplDataTool,
        title: string,
        description: string,
        shape: Record<string, z.ZodType>,
      ) =>
        server.registerTool(name, { title, description, inputSchema: z.object(shape) }, async (input: Record<string, unknown>) => {
          const auth = await checkKey(key, "mcp", `fpl:${tool}`);
          if (!auth.ok) return fail(auth.error);
          const p = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v == null ? undefined : String(v)]));
          const result = await fplData(tool, p);
          if (!result.ok) return fail(result.error);
          const d = result.data;
          return text(`${d.summary}${d.truncated ? ` Showing the first ${d.rows.length} of ${d.truncated}; narrow with position or club.` : ""}\n\n${JSON.stringify(d.rows, null, 1)}`);
        });

      fplTool("fpl_injuries", "injuries", "FPL injuries and news",
        "Every Premier League player FPL has flagged (injured, doubtful, suspended), most-owned first, with FPL's news text, when it was added and the chance of playing next round. From FPL's own data, refreshed nightly.",
        { position: fplPosition, club: fplClub });
      fplTool("fpl_price_changes", "price_changes", "FPL price changes",
        "Real FPL price rises and falls over the last N days (default 7), newest first, with old and new price and ownership. For tonight's likely changes use fpl_price_board.",
        { days: z.number().int().min(1).max(30).optional().describe("1 to 30, default 7"), direction: z.enum(["all", "rise", "fall"]).optional(), position: fplPosition, club: fplClub });
      fplTool("fpl_fixtures", "fixtures", "FPL fixture difficulty",
        "Each Premier League club's next N gameweeks (default 5) with FPL's difficulty rating, easiest run first.",
        { gameweeks: z.number().int().min(1).max(8).optional().describe("1 to 8, default 5"), club: fplClub });
      fplTool("fpl_set_pieces", "set_pieces", "FPL set-piece takers",
        "First and second choice penalty, free-kick and corner takers at every club, as FPL publishes them.",
        { position: fplPosition, club: fplClub });

      for (const spec of Object.values(VIZ_REGISTRY)) {
        server.registerTool(
          toolName(spec.id),
          {
            title: spec.title,
            description:
              `Draw ${spec.title.toLowerCase()} exactly as on flickstat.com: ${spec.description} Filters are the card's own. ` +
              (spec.entity === "player"
                ? "Without a match it draws his whole season in one image, so call it once for a season question rather than once per match. "
                : "") +
              "Returns the image with the flickstat.com mark, a summary with the card's numbers, and links (a keyless image link, an interactive embed, the Flickstat page). Use get_options for the values each filter takes.",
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
            const r = loaded.data.response;
            const words = `${r.summary.text}\n\nImage: ${r.image_url}\nEmbed: ${r.embed_url}\nOn Flickstat: ${r.page_url}`;
            try {
              const { png } = await vizPng(loaded.data, parseSize(size), origin);
              return {
                content: [
                  { type: "image" as const, data: png.toString("base64"), mimeType: "image/png" },
                  { type: "text" as const, text: words },
                ],
              };
            } catch (e) {
              console.error("mcp render failed", spec.id, slug, e);
              // The numbers and links do not need the picture: give them, and
              // say the image is missing, rather than fail the whole call.
              return text(
                `The image could not be drawn just now (a rendering problem on Flickstat's side; trying again later may work). Everything else is here:\n\n${words}`,
              );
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
    return apiJson(
      { error: "This connector URL has no valid key. Get yours at https://www.flickstat.com/account." },
      { status: 401 },
    );
  }
  return buildHandler(key, request)(request);
}

export { handle as GET, handle as POST, handle as DELETE };
