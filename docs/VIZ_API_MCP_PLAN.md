# Flickstat Viz API + MCP: plan

Status: plan agreed 2026-12-29 (decisions in section 9). Nothing built yet.
First ship: the player heatmap, end to end (section 7).

## 1. The idea

Anyone (a content creator, a journalist, an AI assistant, us) asks for a
Flickstat visual by name and filters, for example "Elliot Anderson's heatmap,
passes only", and gets back that exact card in the exact Flickstat design,
with a link back to flickstat.com. Every delivery carries the brand, so each
use is distribution for us.

**Two rules this plan follows:**

1. **No new filters.** The parameters of a request are the filters that card
   already has on the site, with the same values. If a filter is not on the
   site, the API does not offer it. A request is "open this card with these
   controls already set".
2. **Serve each visual the way it works on the site.** An interactive card is
   delivered interactive (the live component, which the viewer can keep
   using); a still image is the fallback for places that cannot run it (X,
   Instagram, chat clients without UI support).

## 2. Feasibility: yes, and most of it already exists

| Need | What exists today |
|---|---|
| Data per player / team / match | RPCs keyed on `lens_player_id` + competition + season (`get_player_touch_events`, `get_player_passes`, `get_player_shots`, `get_player_defensive_actions`, ...), team RPCs (`get_team_pressing_zones`, `get_league_pressing_board`, ...) and match RPCs (`get_match_pass_network`, `get_match_attack_routes`, `get_match_zone_control`, ...). |
| The visuals | The components themselves, with all the design work done. |
| The filters | Each card's filters live in its model hook or component state (section 4 lists every one). |
| A branded export | `Shareable` turns a card into a branded PNG (html-to-image, canvas-safe) and builds share links. |
| Name to entity | `/api/search`, `get_player_by_slug`, `get_team_by_slug`, `get_match_by_slug` (which since 0170 also finds rescheduled matches). |
| Caching | Data changes only when the pipeline runs, and it already revalidates cache tags. |

What has to be built:

1. **Filters can't be set from outside.** Every card starts at `useState("all")`
   (or its equivalent). Each needs an optional `initial` input with the same
   keys and values as its controls. Site defaults stay unchanged.
2. **Some filter options depend on the data.** The pass network's thresholds
   are "All" plus two steps scaled to that team's busiest pair in that match
   (about 25% and 50%), so a "25+" step exists in some matches and not in
   others. The match chips are that player's matches. The API must offer the
   options that exist for the requested entity, never accept arbitrary values.
3. **Framing.** `next.config.ts` allows only our portfolio origins to frame
   the site. Embeds need their own policy.
4. **Firewall.** Vercel Bot Protection challenges any non-browser client
   (`docs/BOT_PROTECTION.md`). The API and MCP endpoints need a bypass rule
   plus our own auth, like `/api/revalidate`.
5. **Server-side images.** `next/og` (satori) cannot run our Tailwind
   components or the canvas heatmap, so same-design PNGs need a headless browser.

## 3. Architecture: one registry, four surfaces

```
                       ┌─────────────────────────────┐
                       │  VIZ REGISTRY (one file)     │
                       │  per card: entity, filters   │
                       │  (mirroring the site),       │
                       │  options resolver, loader,   │
                       │  component, size, summary    │
                       └──────────────┬──────────────┘
          ┌───────────────┬───────────┴──────┬──────────────────┐
          ▼               ▼                  ▼                  ▼
   www/embed/...    api/v1 .../*.png    api/v1/...          api/mcp
   live card        PNG (headless       JSON: summary,      tools generated
   (same React      browser shoots      options, embed +    from the registry
   component)       the embed)          image URLs
```

One registry entry per card. The filters in it are typed from the card's own
types (`HeatmapFilter`, `PassFilter`, `ShotFilter`, ...), so the API cannot
drift from the site: change a chip on the site and the API changes with it.

```ts
// lib/viz/registry.ts (sketch)
"player.heatmap": {
  entity: "player",
  scope: ["competition", "season"],                   // the player page's scope
  filters: {
    filter: z.enum(["all", "pass", "carry", "shot", "dribble", "defensive"]),  // = HeatmapFilter
    match: matchOf("player"),                         // "all" or one of HIS matches
    zone: z.number().int().min(0).max(17).optional(), // opens a zone, as a click does
  },
  options: (player, scope) => ({ match: playerMatches(player, scope) }),  // data-driven values
  load: (player, scope) => getPlayerTouchEvents(player.lens_player_id, scope),
  Component: HeatmapZones,
  summarize: (data, f) => ({ touches, mainZone, attHalfPct }),  // the card's own stat strip
}
```

`options` is what makes data-dependent filters safe: for a match pass
network it returns that match's actual threshold steps; for a player it
returns the matches he played. An invalid value gets a 400 listing the valid
ones, which is also how an AI assistant corrects itself.

### 3.1 Embeds: `/embed/{viz}/{slug}?filters`

`flickstat.com/embed/player-heatmap/elliot-anderson?filter=pass&zone=9`

- Renders the real component, interactive exactly as on the site, opened with
  the requested filters set. The viewer can keep using every control.
- No site chrome; a slim footer with the logo and "View on Flickstat" (UTM-tagged).
- `frame-ancestors *` for `/embed/*` only; the rest of the site keeps its
  clickjacking protection.
- **oEmbed** (`/api/oembed`): paste a flickstat.com link into WordPress, Ghost,
  Notion or Discord and the card appears.
- An **"Embed"** item in the existing `Shareable` menu copies the iframe code
  for the card *as currently filtered*, so the site itself is the request
  builder: set the chips, click Embed.

### 3.2 Images: `api.flickstat.com/v1/{viz}/{slug}.png?filters`

The core output. Ask for a card, get the card as a PNG with **flickstat.com
engraved on it**.

- Headless Chromium opens the embed in a static mode and screenshots it, so
  the PNG is identical to the site. It reuses the `Shareable` export layout:
  the brand strip, the context line ("Heatmap · 2026/27 · Premier League ·
  excl. corners") and the flickstat.com mark.
- Runs as a Vercel function with `@sparticuz/chromium` to start; can move to
  the VM we already run for the WC relay if volume makes that cheaper.
- Cached in Supabase Storage, keyed by `viz + filters + data version` (the
  last pipeline run). Repeats are a file read; the nightly run refreshes them.
- Sizes: 1200x800 (blog), 1080x1350 (X/Instagram, our X graphics shell), 1080x1080.

### 3.3 JSON API: `api.flickstat.com/v1/...`

```
GET /v1/resolve?q=elliot anderson&type=player     -> candidates, for disambiguation
GET /v1/catalog                                     -> every card and its filters
GET /v1/options/player-heatmap/elliot-anderson      -> his seasons, his matches
GET /v1/player-heatmap/elliot-anderson.png?filter=pass   -> the PNG
GET /v1/player-heatmap/elliot-anderson?filter=pass       -> JSON:
  { viz, entity, filters (resolved), summary, image_url, embed_url, page_url, data_as_of }
```

### 3.4 MCP connector: `api.flickstat.com/mcp`

Remote MCP (streamable HTTP, Vercel's `mcp-handler`, inside the same Next
app). A creator adds it in Claude, ChatGPT, Cursor or any MCP client by
pasting the connector URL, then asks in plain words: "show me Elliot
Anderson's heatmap, passes only".

Tools come from the registry: `find_player` / `find_team`,
`list_visualizations`, `get_options`, and one tool per card whose input
schema is that card's filters. A result is the PNG (with the flickstat.com
mark), a one-line summary the assistant can talk about, and the links. With
the **MCP Apps** extension (Claude, ChatGPT) the result also carries the
embed, so the card is live and interactive inside the chat. Re-check host
support when building; it moves fast.

### 3.5 Keys: one key per creator

Free, but every request carries a key, so we know who uses what and can
switch off abuse.

- A creator signs in to Flickstat (auth already exists) and gets **one key**
  on the account page. The same key works for the API and the connector.
  Regenerate revokes the old one.
- API: `Authorization: Bearer fs_...`.
- Connector: the key is part of the URL, `https://api.flickstat.com/mcp/fs_...`,
  because pasting a URL is the one thing every MCP client supports. (OAuth can
  replace it later without changing the tools.) A URL key can leak into logs,
  which is why regenerating is one click.
- Embeds stay keyless: they are loaded by readers' browsers, not by the
  creator, and they are what spreads.
- Table `api_keys` (hashed key, owner, created, revoked) and `api_usage`
  (key, day, viz, count). Usage is the data we need to decide on a paid plan.

## 4. The cards and their existing filters

This is the parameter set. Every value is copied from the component as it
ships today.

### Player cards (scope: competition + season, as the player page picks)

| Card | Filters (site values) |
|---|---|
| **Heatmap** (`HeatmapZones`) | `filter`: all, pass, carry, shot, dribble, defensive · `match`: all or one of his matches · `zone`: one of the 18 zones (opens it) |
| **Pass map** (`PassMap`) | `filter`: all, progressive, key, corner · `match` · `zone` · `zone_outcome`: all, ok, fail · `zones`: on/off |
| **Shot map** | `season`: all or one · `filter`: ALL, GOALS, ON TARGET, BIG CHANCES · `match` · `zone` (pinned) · `outcome`: goal, own, saved, post, missed · `uniform_size`: on/off |
| **Defensive map** | `type`: all, Tackle, Interception, BallRecovery, Aerial, Clearance · `match` · `outcome`: all, won, lost |
| **Save map** (keepers) | `season`: all or one · `filter`: ALL, SAVED, CONCEDED, BIG CHANCES · `match` · `zone` (pinned) · `outcome` (pinned) · `uniform_size`: on/off |

### Team cards

| Card | Filters |
|---|---|
| **Pressing zones** (`TeamPressingZones`) | `type`: all, tackle, interception, recovery · `mode`: team, diff · `third`: one of the three pitch thirds · `zone` |
| **Pressing board** (`TeamPressingBoard`) | `metric`: ppda, height |

### Match cards

| Card | Filters |
|---|---|
| **Pass network** (`MatchPassNetwork`) | `side`: home, away · `min_passes`: All or one of that match's two steps (from `options`) · `player`: focus one player |
| **How they attacked** | `metric`: attacks, shots, xg · `side`: home, away |
| **Zone dominance** | `view`: control, regains, home, away · `filter`: all, h1, h2, level, home_ahead, away_ahead |
| Header, key events, lineups, xG, momentum | no filters: served as they render |

The remaining cards (radar, comparison, grades, season tables, team
chance creation, fouls, goal timing...) get their rows when they join the
registry, following the same rule.

Two things are deliberately **not** in the API because they are not on the
site: a "last N matches" window (the match chips are all-or-one) and a season
pass network for a team (the network is per match). If we want either, it
goes on the site first and the API inherits it.

## 5. Domain: `api.flickstat.com` for machines, `www` for people

**Recommendation: put the API, the images and the connector on
`api.flickstat.com`; keep embeds on `www.flickstat.com/embed`.** Same Next
app and same Vercel project, so it costs a DNS record, not a second service.

Why a subdomain for the machine traffic:

1. **The firewall.** `www` runs Vercel Bot Protection on Challenge, which
   blocks every script. A path exception on `www` (like `/api/revalidate`)
   is one rule per path and easy to get wrong. On `api.` the whole host has
   one rule: no browser challenge, key required, rate-limited. The site's
   protection stays exactly as it is.
2. **Cookies.** We have been bitten by cookie host splits before (the
   apex/www auth break). Keyed API traffic on its own host never sees or
   sends the site's auth cookies.
3. **It can move.** If renders get heavy we can run them on the VM or a
   separate service without changing a single URL creators have saved.
4. **It reads as a product.** `api.flickstat.com/mcp` is what a creator
   pastes and what we print in the pitch.

Why embeds stay on `www`: they are pages for people, they need the normal
site and CDN, and "flickstat.com" in the iframe source is the brand.

## 6. Abuse and cost

- Per-key limits on the render endpoint (the only expensive one) plus the
  existing 300/min/IP in `proxy.ts`.
- Test that `/embed/*` loads inside a third-party iframe with Bot Protection
  on: a challenge inside an iframe may never complete (third-party cookies).
  If it fails, `/embed/*` gets its own firewall rule.
- Cost is renders, and the Storage cache makes repeats free.
- Data sources: all of ours (WhoScored, BSD, FPL, Transfermarkt), as on the
  site.

## 6a. Security: what stops the API being used to copy the data

Rules every card follows (reviewed 2026-12-30):

- **Pictures and printed numbers, never coordinates.** The JSON and MCP
  results carry the card's own stat line and links. Single-event listings
  (options) give minute, type, outcome, receiver and coarse zone names,
  capped at 200 per call and only for a match or a zone, never a season.
- **One daily limit per account** (100 calls; a paid tier can raise it),
  summed over every key the account has had (0177), so regenerating a key
  gains nothing. Calls from one account are counted one at a time under a
  lock (0179), so a parallel burst cannot overshoot it. At most 10
  new keys a day per account; anonymous accounts get none.
- **Keys** are stored as SHA-256 only; a key is shown once. Every call is
  checked and counted in one round trip (`use_api_key`).
- **Keys travel in the `Authorization` header only**, never a query
  string, which would leak into logs, history and pasted links.
- **Image links are signed, not keyed** (`lib/viz/sign.ts`): an HMAC over
  the card, entity and filters opens that one image with no key. Changing
  any filter breaks it; it works on no other endpoint.
- **Nothing keyed is shared-cached**: keyed images are
  `Cache-Control: private`, JSON is `no-store`. A signed image can only
  ever be that image, so it may be CDN-cached.
- **Filter values are capped** at 160 characters and slugs at 120.
- **Every value is validated against the data** before anything runs; a
  slug must be a real player; the renderer only ever loads our own embed
  page (the origin is fixed in production, the path escaped).
- **Rendering is bounded**: at most 3 pages at once per server instance,
  the Storage cache absorbs repeats, and the account limit caps the total.
- **The renderer gets past Bot Protection with a secret header**
  (`x-flickstat-render`, from `VIZ_RENDER_BYPASS_SECRET`), sent only to our
  own origin, never to the crest hosts the page also loads. The firewall
  bypass rule must match that header AND the `/embed/` path.
- **The embed page stays behind Bot Protection.** It carries the full
  season of events the interactive card needs, the same as the player page
  does, so it gets the player page's protection. If the challenge breaks
  iframes, relax only the challenge on `/embed/*`, never the deny rules.
- **The api host** exempts itself from the browser-only rules (vercel.json)
  and serves nothing but `/v1` and `/mcp`, so the exemption cannot reach a
  page. Its own limits: the key, the account quota, and 300/min/IP.

## 7. Phases: ship one card end to end, then translate

**Ship 1: the player heatmap, every surface.** One card, done completely,
so the creators we pitch see the real thing:

1. Registry with one entry (`player-heatmap`), typed from `HeatmapFilter`.
2. `HeatmapZones` / `useHeatmapModel` accept `initial` (`filter`, `match`,
   `zone`) and a static mode. Site defaults unchanged.
3. `www.flickstat.com/embed/player-heatmap/{slug}`: live card, footer,
   `frame-ancestors *` for `/embed/*`, "Embed" in the Shareable menu.
4. PNG render with the flickstat.com mark, three sizes, Storage cache.
5. `api.flickstat.com`: domain + firewall rule, `/v1/resolve`,
   `/v1/options`, `/v1/player-heatmap/{slug}(.png)`.
6. Keys: `api_keys` / `api_usage`, the account page key, bearer auth.
7. MCP connector at `api.flickstat.com/mcp/{key}`: `find_player`,
   `player_heatmap`, PNG + summary, MCP Apps UI where supported.
8. A short docs page (generated from the registry) to hand creators.

Roughly 2.5 to 3 weeks. Then we show it to creators and look at the response.

**Translate:** each further card is an `initial` prop, a static mode and a
registry entry, about 1-2 days each, and it appears on every surface at
once. Suggested order: pass map, shot map, match pass network, team
pressing zones, then the rest of section 4.

**Later, if the response is good:** a paid tier on top of the existing
keys and usage counts.

## 7a. The reference page (keep it current every ship)

The creator-facing reference is a private Claude artifact ("Flickstat Viz
API"), generated from the registry's own catalog so it cannot drift:

1. With the dev server running, save `/api/v1/catalog` as catalog.json.
2. Render each card's example (the requests in `EXAMPLES` in
   `docs/viz-api/build-reference.mjs`) and save them as
   `img/<card id>.webp`, about 1200 px wide.
3. `node docs/viz-api/build-reference.mjs catalog.json <out dir>`
4. Republish the out dir to the same artifact.

A new card needs only step 2 for its image and an `EXAMPLES` entry; its
filters, endpoints and description come from the registry.

## 8. Changes to existing code

- Each card in the registry gains an optional `initial` prop with exactly its
  existing filter keys. Defaults unchanged, so the site behaves the same.
- A `static` render mode per card (no hover, no mid-animation capture),
  reusing the Shareable canvas snapshot.
- `next.config.ts`: a second `frame-ancestors` rule for `/embed/*`.
- `proxy.ts`: route `api.flickstat.com` requests to the API routes.
- New: `lib/viz/registry.ts`, `app/embed/...`, the API and MCP routes,
  `app/api/oembed`, migration for `api_keys`/`api_usage`, account page key.
- Pipeline: only a "data version" stamp for the render cache.
- Outside the repo: DNS for `api.flickstat.com`, the Vercel domain alias and
  its firewall rule.

## 9. Decisions (answered 2026-12-29)

1. **Licensing:** not a concern for now; use all our sources.
2. **Audience:** creators first. Embeds and images, plus the connector.
   Input: "this visual of this player / club". Output: that visual with
   flickstat.com engraved.
3. **Access:** free, with one key per creator for the API and the connector.
   Embeds keyless.
4. **First card:** one card end to end, then translate. Player heatmap.
5. **Paid tier:** later, after seeing how creators respond.
6. **Domain:** `api.flickstat.com` for API, images and connector; embeds on
   `www` (section 5).
