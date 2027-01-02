#!/usr/bin/env node
/**
 * Builds the Flickstat Viz API reference page from the registry's own catalog,
 * so the page can never list a filter the API does not accept.
 *
 *   node docs/viz-api/build-reference.mjs <catalog.json | catalog URL> <out dir>
 *
 * The catalog is GET /v1/catalog (api.flickstat.com/, or /api/v1/catalog on a
 * dev server), generated from frontend/lib/viz/registry.ts. The out dir gets
 * index.html; it should already hold img/<card id>.webp for each card and
 * img/hero-key-pass.webp. Re-run after every ship, then republish the page.
 *
 * EXAMPLES below are real requests: each one is the request its image was
 * drawn from. Change one, re-render its image.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const [src, outDir] = process.argv.slice(2);
if (!src || !outDir) {
  console.error("usage: build-reference.mjs <catalog.json | URL> <out dir>");
  process.exit(1);
}
const catalog = src.startsWith("http") ? await (await fetch(src)).json() : JSON.parse(readFileSync(src, "utf8"));

const EXAMPLES = {
  "player-heatmap": {
    q: "filter=pass",
    say: "Elliot Anderson's heatmap, passes only",
    img: "player-heatmap",
    alt: "Elliot Anderson's 2026/27 heatmap, passes only: 1,284 passes, busiest in central areas either side of halfway",
    extra: { img: "player-heatmap-zone", q: "zone=central-opp-half&zone_action=defensive&size=portrait", caption: "Phone layout, a zone open on its Defensive chip" },
  },
  "player-pass-map": {
    q: "match=manchester-city-vs-chelsea-2026-12-12&filter=key",
    say: "Anderson's key passes against Chelsea",
    img: "player-pass-map",
    alt: "Elliot Anderson's three key passes against Chelsea on 12 December",
    extra: { img: "player-pass-map-portrait", q: "match=manchester-city-vs-chelsea-2026-12-12&filter=key&pass=1983685_909&size=portrait", caption: "One pass: the 46' key pass to Haaland, phone layout" },
  },
  "player-defensive-map": {
    q: "match=manchester-city-vs-hull-2026-12-19&action=1983712_1111",
    say: "Anderson's 69th-minute tackle against Hull",
    img: "player-defensive-map",
    alt: "Elliot Anderson's defensive actions against Hull, with his won tackle in the 69th minute picked",
  },
  "match-pass-network": {
    slug: "manchester-city-vs-chelsea-2026-12-12",
    q: "min_passes=12&player=elliot-anderson",
    say: "Man City's pass network against Chelsea, focused on Anderson",
    img: "match-pass-network",
    alt: "Manchester City's pass network in their 3-3 draw with Chelsea, focused on Elliot Anderson and his partners",
    extra: { img: "match-pass-network-link", q: "link=marc-guehi,elliot-anderson", caption: "One pair picked: Guéhi and Anderson, 19 passes each way", wide: true },
  },
  "match-attack-routes": {
    slug: "manchester-city-vs-chelsea-2026-12-12",
    q: "metric=xg&side=away&route=left",
    say: "How City and Chelsea attacked, by xG, with Chelsea's left channel spotlighted",
    img: "match-attack-routes",
    alt: "How Manchester City and Chelsea attacked in their 3-3 draw, share of xG by route, Chelsea's left channel spotlighted",
  },
  "match-zone-dominance": {
    slug: "manchester-city-vs-chelsea-2026-12-12",
    q: "view=regains&filter=h2&zone=attacking-left",
    say: "Where City and Chelsea won the ball back in the second half, City's attacking left spotlighted",
    img: "match-zone-dominance",
    alt: "Zone dominance in Manchester City 3-3 Chelsea: where each side won the ball back in the second half, with City's attacking third on the left spotlighted",
  },
  "match-shot-map": {
    slug: "manchester-city-vs-chelsea-2026-12-12",
    q: "shot=bsd_3155",
    say: "Haaland's goal against Chelsea on the match shot map",
    img: "match-shot-map",
    alt: "Every shot in Manchester City 3-3 Chelsea, with Erling Haaland's 52nd-minute goal picked: 0.37 xG, open play, left foot",
  },
  "match-player-scatter": {
    slug: "manchester-city-vs-chelsea-2026-12-12",
    q: "preset=ball-carrying&player=elliot-anderson",
    say: "Who drove the ball forward for City and Chelsea, with Anderson picked",
    img: "match-player-scatter",
    alt: "Every player in Manchester City 3-3 Chelsea on dribbles against progressive passes, with Elliot Anderson picked",
  },
  "match-key-events": {
    slug: "manchester-city-vs-chelsea-2026-12-12",
    q: "filter=goals",
    say: "The goals in City 3-3 Chelsea",
    img: "match-key-events",
    alt: "The goals in Manchester City 3-3 Chelsea on one timeline",
  },
  "match-lineups": {
    slug: "manchester-city-vs-chelsea-2026-12-12",
    q: "player=iliman-ndiaye",
    say: "City and Chelsea's lineups, with Ndiaye picked",
    img: "match-lineups",
    alt: "Both lineups in Manchester City 3-3 Chelsea, with Iliman Ndiaye picked: on at 45 minutes for Antoine Semenyo, scored at 61",
  },
  "match-header": { slug: "manchester-city-vs-chelsea-2026-12-12", q: "", say: "The City v Chelsea score header", img: "match-header", alt: "The score header of Manchester City 3-3 Chelsea" },
  "match-expected-goals": { slug: "manchester-city-vs-chelsea-2026-12-12", q: "", say: "Expected goals in City v Chelsea", img: "match-expected-goals", alt: "Expected goals in Manchester City 3-3 Chelsea: 3.63 to 1.53" },
  "match-momentum": { slug: "manchester-city-vs-chelsea-2026-12-12", q: "", say: "The momentum of City v Chelsea", img: "match-momentum", alt: "The momentum of Manchester City 3-3 Chelsea at full time, with the goals marked" },
  "match-stats": { slug: "manchester-city-vs-chelsea-2026-12-12", q: "rows=summary", say: "City v Chelsea's key stats", img: "match-stats", alt: "Key team stats for Manchester City 3-3 Chelsea" },
  "team-pressing-zones": { slug: "manchester-city", q: "type=recovery&mode=diff&third=final&zone=final-third-left-wing-1", say: "Where City win the ball back high, against the league", img: "team-pressing-zones", alt: "Manchester City's recoveries against the league average, final third, with the left wing zone picked: 15 against 8.9" },
  "team-pressing-board": { slug: "manchester-city", q: "metric=height&club=arsenal", say: "How City press compared with every club, Arsenal spotlighted", img: "team-pressing-board", alt: "Every Premier League club's press height, Manchester City highlighted and Arsenal spotlighted" },
  "team-foul-board": { slug: "manchester-city", q: "quadrant=aggressive&club=arsenal", say: "City's foul DNA, with Arsenal picked", img: "team-foul-board", alt: "Every Premier League club on fouls per match against foul height, aggressive press quadrant on, Arsenal picked" },
  "team-pass-network": { slug: "manchester-city", q: "player=elliot-anderson&direction=given", say: "Who Anderson passes to most at City this season", img: "team-pass-network", alt: "Manchester City's season pass network focused on Elliot Anderson's passes given" },
  "team-chance-creation": { slug: "manchester-city", q: "creator=elliot-anderson&chance=manchester-city-vs-chelsea-2026-12-12/46/elliot-anderson", say: "Anderson's key pass against Chelsea, among City's chances", img: "team-chance-creation", alt: "Manchester City's chances created by Elliot Anderson, with his 46th-minute key pass against Chelsea picked" },
  "team-goal-timing": { slug: "manchester-city", q: "view=for&goal=manchester-city-vs-chelsea-2026-12-12/51", say: "When City score, with Haaland's goal against Chelsea", img: "team-goal-timing", alt: "When Manchester City score, in fifteen-minute bands, with Haaland's 51st-minute goal against Chelsea picked" },
  "team-season-trajectory": { slug: "manchester-city", q: "view=pace&club=arsenal", say: "City's points race against Arsenal", img: "team-season-trajectory", alt: "Manchester City's points pace through the season against Arsenal" },
  "team-standings": { slug: "manchester-city", q: "view=near", say: "The table around City", img: "team-standings", alt: "The Premier League table around Manchester City" },
  "team-fixtures": { slug: "manchester-city", q: "view=results&match=manchester-city-vs-chelsea-2026-12-12", say: "City's results, with the Chelsea draw opened", img: "team-fixtures", alt: "Manchester City's results, with the 3-3 against Chelsea expanded" },
  "team-squad": { slug: "manchester-city", q: "sort=goals", say: "City's squad by goals", img: "team-squad", alt: "Manchester City's squad sorted by goals" },
  "team-header": { slug: "manchester-city", q: "", say: "City's header", img: "team-header", alt: "Manchester City's header: position, points, form" },
  "team-formation": { slug: "manchester-city", q: "", say: "City's latest formation", img: "team-formation", alt: "Manchester City's formation and XI from their latest match" },
  "player-save-map": { slug: "david-raya", q: "match=arsenal-vs-manchester-city-2026-11-29&shot=bsd_2018", say: "Raya's save from Haaland against City", img: "player-save-map", alt: "David Raya's save map against Manchester City, with his 44th-minute save from Erling Haaland picked" },
  "player-fpl": { slug: "bukayo-saka", q: "", say: "Saka's FPL card", img: "player-fpl", alt: "Bukayo Saka's Fantasy Premier League card: price, ownership, injury news, the five-section spine, his midfielder block and gameweek form" },
  "fpl-price-board": { slug: "premier-league", q: "likely=on", say: "Tonight's likely FPL price changes", img: "fpl-price-board", alt: "The FPL price board filtered to players very likely or set to change price tonight" },
  "player-shot-map": {
    q: "match=manchester-city-vs-fulham-2026-11-21&shot=bsd_1282",
    say: "Anderson's goal against Fulham",
    img: "player-shot-map",
    alt: "Elliot Anderson's shots against Fulham, with his 57th-minute goal from the edge of the box picked",
  },
};
const SLUG = "elliot-anderson";
const slugOf = (id) => EXAMPLES[id]?.slug ?? SLUG;
const API = "https://api.flickstat.com";
const SITE = "https://www.flickstat.com";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const have = (img) => existsSync(join(outDir, "img", `${img}.webp`));

/** One code line with a Copy button. */
const code = (text, label) =>
  `<div class="code"><code>${esc(text)}</code><button type="button" class="copy" data-copy="${esc(text)}" aria-label="Copy ${esc(label)}">Copy</button></div>`;

const cardSection = (c) => {
  const ex = EXAMPLES[c.id];
  const rows = c.filters
    .map(
      (f) => `<tr><td class="pn"><code>${esc(f.name)}</code></td><td>${f.values ? f.values.map((v) => `<code>${esc(v)}</code>`).join(" ") : "<span class=\"dim\">from the data, see options</span>"}</td><td><code>${esc(f.default)}</code></td><td>${esc(f.description)}</td></tr>`,
    )
    .join("");
  const img = ex && have(ex.img) ? `<figure><img src="img/${ex.img}.webp" alt="${esc(ex.alt)}" loading="lazy"></figure>` : "";
  const extra = ex?.extra && have(ex.extra.img)
    ? `<figure class="${ex.extra.wide ? "" : "tall"}"><img src="img/${ex.extra.img}.webp" alt="${esc(ex.extra.caption)}" loading="lazy"><figcaption>${esc(ex.extra.caption)}<br>${code(`${API}/v1/${c.id}/${slugOf(c.id)}.png?${ex.extra.q}`, "this request")}</figcaption></figure>`
    : "";
  const shotsClass = ex?.extra?.wide ? "shots stacked" : "shots";
  return `
<section class="band card" id="${esc(c.id)}">
  <div class="wrap">
    <h2>${esc(c.title)}</h2>
    <p class="lede">${esc(c.description)}</p>
    ${ex ? `<p class="ask">Ask for it: <q>${esc(ex.say)}</q></p>${code(`${API}/v1/${c.id}/${slugOf(c.id)}.png${ex.q ? `?${ex.q}` : ""}`, "image request")}` : ""}
    <div class="${shotsClass}">${img}${extra}</div>
    <h3>Filters</h3>
    <p class="dim">${c.filters.length ? "Exactly" : "This card has none:"} the card's own controls on flickstat.com${c.filters.length ? ", with its values" : ""}. Values that depend on the data (his matches, the zones he has) are listed by <code>/v1/options/${esc(c.id)}/{slug}</code>.</p>
    <table class="stack"><thead><tr><th>Filter</th><th>Values</th><th>Default</th><th>What it does</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>Endpoints</h3>
    <ul class="eps">
      <li><span>Image</span>${code(`${API}${c.endpoints.image}`, "image endpoint")}</li>
      <li><span>Summary and links</span>${code(`${API}${c.endpoints.json}`, "JSON endpoint")}</li>
      <li><span>Filter values</span>${code(`${API}${c.endpoints.options}`, "options endpoint")}</li>
      <li><span>Live embed</span>${code(c.endpoints.embed, "embed URL")}</li>
    </ul>
  </div>
</section>`;
};

const cards = catalog.cards;
const nav = cards.map((c) => `<a href="#${esc(c.id)}">${esc(c.title.replace(/^Player /, ""))}</a>`).join("");
const built = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flickstat Viz API</title>
<meta name="claude:search" content="Reference for the Flickstat Viz API and MCP connector: ask for any Flickstat football card by player and filters and get the site's own card back as an image, an embed or a tool result in Claude or ChatGPT. Lists every card, every filter with its values, the endpoints, limits and errors, with real example images. A developer docs page in Flickstat's dark style with its coral accent.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600;700&family=DM+Sans:opsz,wght@9..40,400;9..40,600&family=Geist+Mono:wght@500&display=swap">
<style>
:root{color-scheme:light dark;--bg:light-dark(#fafafa,#1a1a1a);--ink:light-dark(#1a1a1a,#f5f5f5);--panel:light-dark(#ffffff,#272727);--line:light-dark(#e6e6e6,#353535);--dim:light-dark(#535353,#a3a3a3);--coral:#ff4f38;--coral-ink:light-dark(#c8230d,#ff7664)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:72px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 "DM Sans",system-ui,sans-serif;overflow-x:clip}
.band{padding-block:clamp(28px,4vw,64px);padding-left:max(5vw,16px);padding-right:max(5vw,16px)}
.wrap{max-width:1240px;margin:0 auto}
h1,h2,h3{font-family:"Space Grotesk",system-ui,sans-serif;line-height:1.05;margin:0 0 .5em}
h1{font-size:clamp(34px,5vw,52px)}h2{font-size:clamp(28px,3.6vw,40px)}h3{font-size:20px;margin-top:1.6em}
p{margin:0 0 1em;max-width:70ch}
a{color:var(--coral-ink)}
code{font:500 14px/1.5 "Geist Mono",ui-monospace,monospace;overflow-wrap:anywhere}
.dim{color:var(--dim)}
.hero{background:#1a1a1a;color:#f5f5f5;--dim:#a3a3a3;--panel:#272727;--line:#353535}
.hero .grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(20px,4vw,56px);align-items:center}
@media(max-width:860px){.hero .grid{grid-template-columns:minmax(0,1fr)}}
.mark{font:800 22px/1 "Space Grotesk",sans-serif;letter-spacing:-.02em;margin-bottom:28px}.mark b{color:var(--coral)}
.status{display:inline-block;border:1px solid #535353;border-radius:999px;padding:4px 12px;font-size:14px;color:#d3d3d3;margin-bottom:20px}
.hero img{width:100%;border-radius:12px;display:block}
.hero figcaption{font-size:14px;color:#a3a3a3;margin-top:10px}
.ways{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
@media(max-width:860px){.ways{grid-template-columns:minmax(0,1fr)}}
.way{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:20px}
.way h3{margin-top:0}
.code{display:flex;gap:8px;align-items:center;background:light-dark(#f5f5f5,#111);border:1px solid var(--line);border-radius:8px;padding:8px 8px 8px 12px;margin:8px 0}
.code code{flex:1}
.copy{flex:none;font:600 14px "DM Sans",sans-serif;min-height:36px;padding:0 14px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer}
.copy:focus-visible{outline:2px solid var(--coral);outline-offset:2px}
nav.scroll{display:flex;gap:8px;padding-block:14px;border-bottom:1px solid var(--line)}
nav.scroll a{padding:8px 14px;border-radius:999px;border:1px solid var(--line);color:var(--ink);text-decoration:none;white-space:nowrap;font-size:15px}
.scroll{overflow-x:auto}.scroll a{flex:none}
.card+.card{border-top:1px solid var(--line)}
.lede{font-size:17px}
.ask q{font-style:italic}
.shots{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,1.2fr);gap:20px;margin:20px 0;align-items:start}
.shots:has(figure:only-child),.shots.stacked{grid-template-columns:minmax(0,1fr)}
@media(max-width:860px){.shots{grid-template-columns:minmax(0,1fr)}}
figure{margin:0}figure img{width:100%;display:block;border-radius:12px;border:1px solid var(--line)}
figure.tall img{max-width:360px}
figcaption{font-size:14px;color:var(--dim);margin-top:8px}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{text-align:left;vertical-align:top;padding:10px 12px 10px 0;border-bottom:1px solid var(--line)}
th{font-weight:600;color:var(--dim)}
td code{display:inline-block;margin:0 4px 4px 0;padding:1px 6px;border-radius:5px;background:light-dark(#f5f5f5,#111)}
.pn code{color:var(--coral-ink)}
.eps{list-style:none;padding:0;margin:0}.eps li{display:grid;grid-template-columns:160px minmax(0,1fr);gap:12px;align-items:center}
@media(max-width:600px){.eps li{grid-template-columns:minmax(0,1fr);gap:0}}
.rules{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 32px;padding:0;list-style:none}
@media(max-width:760px){.rules{grid-template-columns:minmax(0,1fr)}}
.rules li{border-top:2px solid var(--coral);padding-top:10px}
footer{color:var(--dim);font-size:14px}
@media(max-width:600px){table{font-size:14px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px;border-bottom:1px solid var(--line)}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:6.5em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:6em;margin-inline-start:-6.5em;color:var(--dim)}.stack td:empty{display:none}}
</style>
<script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script>
</head>
<body>
<header class="band hero">
  <div class="wrap grid">
    <div>
      <div class="mark"><b>flick</b>stat <span class="dim">Viz API</span></div>
      <span class="status">Built, not live yet. Opens at api.flickstat.com</span>
      <h1>Any Flickstat card, by name and filters</h1>
      <p>Ask for a player's, a match's or a club's card with the same filters you click on flickstat.com and get that exact card back, with flickstat.com on it: as an image for your post, a live embed for your page, or in Claude and ChatGPT through the connector. Down to a single pass, tackle, shot or passing pair.</p>
      <p class="dim">${cards.length} cards so far. Free, with one key per account.</p>
    </div>
    <figure>
      ${have("hero-key-pass") ? `<img src="img/hero-key-pass.webp" alt="Elliot Anderson's 46th-minute key pass to Erling Haaland against Chelsea, picked on his pass map with its detail panel">` : ""}
      <figcaption>One pass, by request: Anderson's 46' key pass to Haaland v Chelsea.</figcaption>
    </figure>
  </div>
</header>

<section class="band" id="start">
  <div class="wrap">
    <h2>Three ways to use a card</h2>
    <p>Get your key on your <a href="${SITE}/account">Flickstat account page</a>. One key works for the API and the connector; embeds need none. Find a player's slug with <code>/v1/resolve?q=elliot anderson</code>, a match's with <code>/v1/resolve?type=match&amp;q=man city chelsea</code>, a club's with <code>/v1/resolve?type=team&amp;q=man city</code>.</p>
    <div class="ways">
      <div class="way"><h3>Image</h3><p>A PNG of the card for X, Instagram or a newsletter. Add <code>size=portrait</code> for the phone layout, 1080 px wide.</p>${code(`${API}/v1/player-pass-map/${SLUG}.png?filter=key&key=YOUR_KEY`, "image URL")}<p class="dim">Or send <code>Authorization: Bearer YOUR_KEY</code>.</p></div>
      <div class="way"><h3>Live embed</h3><p>The interactive card in your blog, Substack or Notion. Readers can keep using its filters.</p>${code(`<iframe src="${SITE}/embed/player-heatmap/${SLUG}?filter=pass" width="100%" height="720" style="border:0"></iframe>`, "embed code")}</div>
      <div class="way"><h3>Connector</h3><p>Paste this into Claude or ChatGPT as a custom connector, then ask in plain words.</p>${code(`${API}/mcp/YOUR_KEY`, "connector URL")}<p class="dim">Try: <q>Elliot Anderson's key passes against Chelsea</q>.</p></div>
    </div>
  </div>
</section>

<div class="band" style="padding-block:0"><div class="wrap"><nav class="scroll" aria-label="Cards">${nav}<a href="#one-event">One event</a><a href="#limits">Limits and errors</a></nav></div></div>

${cards.map(cardSection).join("")}

<section class="band" id="one-event">
  <div class="wrap">
    <h2>One pass, one tackle, one shot</h2>
    <p>Every single event has a permanent id. Ask for a match's options to list them, then pass the id: the card opens on that event, picked as a click on it does, with its detail panel.</p>
    ${code(`${API}/v1/options/player-pass-map/${SLUG}?match=manchester-city-vs-chelsea-2026-12-12&filter=key`, "options request")}
    <p class="dim">Each listed pass comes with its id, minute, type, outcome, receiver and zones. The filter is <code>pass</code> on the pass map, <code>touch</code> on the heatmap, <code>action</code> on the defensive map and <code>shot</code> on the shot map. In Claude, the connector does this lookup itself.</p>
  </div>
</section>

<section class="band" id="limits">
  <div class="wrap">
    <h2>Limits and errors</h2>
    <ul class="rules">
      <li><b>${catalog.daily_limit} calls a day per account</b>, across every key and surface. It resets at midnight UTC.</li>
      <li><b>Your key goes in the <code>Authorization</code> header only.</b> The <code>image_url</code> a card returns is signed instead: it opens that one image with no key, so it is safe to paste into a post. Change a filter and it stops working.</li>
      <li><b>Images and numbers, not raw data.</b> Results carry the card and the figures it prints. Event listings are capped at 200 and need a match or zone.</li>
      <li><b>Every value is checked against the data.</b> A filter the card would not offer is refused, with the values it does offer.</li>
      <li><b>Image sizes:</b> ${catalog.image_sizes.map((s) => `<code>${esc(s)}</code>`).join(" ")}. Images are cached until the next data update.</li>
    </ul>
    <table class="stack">
      <thead><tr><th>Status</th><th>Meaning</th></tr></thead>
      <tbody>
        <tr><td><code>400</code></td><td>A filter value the card does not offer. The response lists the allowed values.</td></tr>
        <tr><td><code>401</code></td><td>No key, or the key is not valid (regenerated or revoked).</td></tr>
        <tr><td><code>404</code></td><td>No such player or card, or no data for that season.</td></tr>
        <tr><td><code>429</code></td><td>The account's daily limit is reached.</td></tr>
        <tr><td><code>502</code></td><td>The image could not be drawn this time. Try again.</td></tr>
      </tbody>
    </table>
  </div>
</section>

<footer class="band"><div class="wrap">Generated ${esc(built)} from <code>/v1/catalog</code>, the registry the API itself runs on. Example images are real renders of the requests shown.</div></footer>

<script>
{
  for (const b of document.querySelectorAll(".copy")) {
    b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; }
      catch { b.textContent = "Select it"; }
      setTimeout(() => { b.textContent = "Copy"; }, 1600);
    });
  }
}
</script>
</body>
</html>
`;

writeFileSync(join(outDir, "index.html"), html);
console.log(`Wrote ${join(outDir, "index.html")}: ${cards.length} cards`);
