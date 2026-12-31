import type { Metadata } from "next";
import Link from "next/link";
import { VIZ_REGISTRY } from "@/lib/viz/registry";
import { API_ORIGIN, SITE_ORIGIN } from "@/lib/viz/common";
import { DAILY_LIMIT } from "@/lib/viz/keys";
import { PolicyEmail } from "@/components/legal/policy-page";

export const metadata: Metadata = {
  title: "API and Connector | FlickStat",
  description:
    "Flickstat's cards as embeds, images and JSON, FPL data, and the Flickstat connector for Claude and other AI apps. Every endpoint, filter and limit.",
};

/* ═══════════════════════════════════════════════════════════
   /developers: the public documentation for the viz API and the connector.
   Linked from the footer beside the privacy policy and terms, and laid out
   like them (components/legal/policy-page.tsx), a little wider for code.

   THE CARD REFERENCE IS THE REGISTRY. Every card, filter, allowed value and
   default below is read from lib/viz/registry.ts at build time, the same
   source the API validates against and the catalog lists, so this page
   cannot describe a filter the API does not take. Only the prose is written
   by hand. Its date is its own (DOCS_UPDATED), not the policies' date, which
   would ask every signed-in user to accept the policies again.
   ═══════════════════════════════════════════════════════════ */

const DOCS_UPDATED = "31 December 2026";
const SLUGS: Record<string, string> = {
  player: "elliot-anderson",
  match: "manchester-city-vs-chelsea-2026-12-12",
  team: "manchester-city",
  league: "premier-league",
};
const ENTITY_LABEL: Record<string, string> = {
  player: "Player cards",
  match: "Match cards",
  team: "Team cards",
  league: "League cards",
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-10 scroll-mt-24">
      <h2 className="mb-3 text-title-small text-text-primary">{title}</h2>
      <div className="space-y-3 text-body-medium text-text-muted">{children}</div>
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.025] px-4 py-3 text-stat-xs text-text-primary/85">
      <code>{children}</code>
    </pre>
  );
}

function Inline({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-text-primary/[0.05] px-1 py-0.5 text-stat-xs text-text-primary/85">{children}</code>
  );
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-[10px] border border-text-primary/[0.06]">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className="border-b border-text-primary/[0.06] px-3 py-2 text-eyebrow text-text-primary/55">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-text-primary/[0.04] align-top">
              {r.map((c, j) => (
                <td key={j} className="px-3 py-2 text-body-small text-text-muted">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CONTENTS: [string, string][] = [
  ["overview", "Overview"],
  ["key", "Your key"],
  ["quick-start", "Quick start"],
  ["endpoints", "Endpoints"],
  ["images", "Images, links and embeds"],
  ["single-events", "One pass, one shot, one goal"],
  ["clubs", "Players who changed club"],
  ["fpl", "FPL data"],
  ["connector", "The connector"],
  ["cards", "Every card and filter"],
  ["errors", "Errors and limits"],
  ["fair-use", "Fair use"],
];

export default function DevelopersPage() {
  const cards = Object.values(VIZ_REGISTRY);
  const byEntity = ["player", "match", "team", "league"].map((e) => ({
    entity: e,
    cards: cards.filter((c) => c.entity === e),
  }));

  return (
    <div className="mx-auto max-w-lg px-4 py-8 md:max-w-3xl md:px-8">
      <h1 className="mb-1 text-title-medium text-text-primary">API and Connector</h1>
      <p className="mb-6 text-eyebrow text-text-muted">Last updated: {DOCS_UPDATED}</p>

      <p className="mb-6 text-body-large text-text-muted">
        Every Flickstat card, as a live embed, an image or numbers, for any player, match or team we cover, with the
        same filters the card has on the site. Plus FPL data, and a connector that lets Claude and other AI apps draw
        them for you from a plain request. Free, with a key.
      </p>

      <nav aria-label="On this page" className="mb-10 rounded-[14px] border border-text-primary/[0.06] bg-text-primary/[0.015] px-4 py-3">
        <p className="mb-2 text-eyebrow text-text-primary/55">On this page</p>
        <ol className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
          {CONTENTS.map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`} className="text-body-small text-text-muted transition-colors hover:text-orange-500">
                {label}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <Section id="overview" title="Overview">
        <p>
          There are four ways to use a card, all built from the same {cards.length} cards on the site:
        </p>
        <Table
          head={["Output", "What you get", "Address"]}
          rows={[
            ["Embed", "The live, interactive card, for an iframe on your site", <Inline key="e">{SITE_ORIGIN}/embed/…</Inline>],
            ["Image", "A PNG of the card with the flickstat.com mark, wide or portrait", <Inline key="i">{API_ORIGIN}/v1/…png</Inline>],
            ["JSON", "The card's numbers, the filters used and the links", <Inline key="j">{API_ORIGIN}/v1/…</Inline>],
            ["Connector", "Claude, ChatGPT or any MCP app draws cards from a plain request", <Inline key="c">{API_ORIGIN}/mcp/your-key</Inline>],
          ]}
        />
        <p>
          The filters are exactly the controls each card shows on Flickstat: its chips, toggles, tabs and the single
          event you can click. Nothing more, so an image always matches what a reader would see on the page.
        </p>
      </Section>

      <Section id="key" title="Your key">
        <p>
          Sign in and create a key on your{" "}
          <Link href="/account" className="text-orange-500 hover:underline">
            account page
          </Link>
          . It is shown once, so keep it somewhere safe; we store only a fingerprint of it. Regenerating gives you a
          new key and switches the old one off at once.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Send it in a header: <Inline>Authorization: Bearer fs_…</Inline>. A key in a web address ends up in logs and
            shared links, so the API does not accept one there.
          </li>
          <li>
            {DAILY_LIMIT} calls a day per account, across the API and the connector together. The count resets at
            midnight UTC. A new key does not reset it.
          </li>
          <li>Image links the API gives you need no key and do not count (see below).</li>
        </ul>
      </Section>

      <Section id="quick-start" title="Quick start">
        <p>Find a slug, see what a card offers, then get the card. In PowerShell:</p>
        <Code>{`$env:FS_KEY = "fs_your_key"
$h = @{ Authorization = "Bearer $env:FS_KEY" }

# 1. Find the player
Invoke-RestMethod "${API_ORIGIN}/v1/resolve?q=david%20raya" -Headers $h

# 2. The shots he faced in one match, each with its id
Invoke-RestMethod "${API_ORIGIN}/v1/options/player-save-map/david-raya?match=arsenal-vs-manchester-city-2026-11-29" -Headers $h

# 3. The save map with one save picked: numbers and links
Invoke-RestMethod "${API_ORIGIN}/v1/player-save-map/david-raya?match=arsenal-vs-manchester-city-2026-11-29&shot=bsd_2018" -Headers $h`}</Code>
        <p>The same with curl:</p>
        <Code>{`curl -H "Authorization: Bearer fs_your_key" \\
  "${API_ORIGIN}/v1/player-save-map/david-raya?match=arsenal-vs-manchester-city-2026-11-29&shot=bsd_2018"`}</Code>
        <p>
          The card call returns its summary, for example &ldquo;faced 5 shots on target, saved 3 (60%) &hellip; Picked:
          Erling Haaland 44&prime;, saved, 0.04 xG&rdquo;, the numbers behind it, and an image link, an embed link and a
          link to the page on Flickstat.
        </p>
      </Section>

      <Section id="endpoints" title="Endpoints">
        <p>
          All on <Inline>{API_ORIGIN}</Inline>, all <Inline>GET</Inline>, all JSON in UTF-8 except the image.
        </p>
        <Table
          head={["Endpoint", "Returns"]}
          rows={[
            [<Inline key="1">/</Inline>, "The catalog: every card, its filters, their values and defaults. No key needed."],
            [<Inline key="2">/v1/resolve?q=…&type=player|match|team</Inline>, "Slugs from a name: \"man city chelsea\" gives match slugs, played matches first."],
            [<Inline key="3">{"/v1/options/{card}/{slug}"}</Inline>, "What each filter accepts for this player, match or team, the card's summary, and with a match or zone, its single events with their ids."],
            [<Inline key="4">{"/v1/{card}/{slug}"}</Inline>, "The card's summary, its numbers, the filters used and its links."],
            [<Inline key="5">{"/v1/{card}/{slug}.png"}</Inline>, "The card as an image. Add size=portrait for X and Instagram."],
            [<Inline key="6">{"/v1/fpl/{tool}"}</Inline>, "FPL lists: injuries, price_changes, fixtures, set_pieces (see FPL data)."],
          ]}
        />
        <p>Filters go in the query string by the names listed for each card below. A season is its start year: 2026 is 2026/27.</p>
      </Section>

      <Section id="images" title="Images, links and embeds">
        <p>
          The <Inline>image_url</Inline> in a card&apos;s answer is signed: it opens that one image, with exactly those
          filters, without your key. Paste it into a post, an <Inline>{"<img>"}</Inline> or a newsletter. Change any
          filter in it and it stops working, so it cannot be used to fetch anything else. It does not count against
          your limit.
        </p>
        <p>
          The <Inline>embed_url</Inline> is the live card, interactive as on the site. Put it in an iframe:
        </p>
        <Code>{`<iframe
  src="${SITE_ORIGIN}/embed/player-heatmap/elliot-anderson?filter=pass"
  width="100%" height="720" style="border:0" loading="lazy"
  title="Elliot Anderson heatmap, Flickstat"></iframe>`}</Code>
        <p>
          Images come in two sizes: <Inline>wide</Inline> (1200 across, drawn at twice that for sharp screens) and{" "}
          <Inline>portrait</Inline> (540 across, the phone layout, for social posts). Each carries the flickstat.com
          mark; please leave it on.
        </p>
      </Section>

      <Section id="single-events" title="One pass, one shot, one goal">
        <p>
          Most cards can open on a single event, picked as a click on it does, with its detail panel: one pass on the
          pass map, one touch on the heatmap, one defensive action, one shot, one chance, one goal. Ask a card&apos;s
          options with a match (or a zone) to list them, each with its id:
        </p>
        <Code>{`${API_ORIGIN}/v1/options/player-pass-map/elliot-anderson?match=manchester-city-vs-chelsea-2026-12-12&filter=key`}</Code>
        <p>
          Then pass the id as the card&apos;s single-event filter: <Inline>pass</Inline>, <Inline>touch</Inline>,{" "}
          <Inline>action</Inline>, <Inline>shot</Inline>, <Inline>chance</Inline> or <Inline>goal</Inline>. Lists come one
          match or zone at a time; for a whole season, draw the card without a match, as it shows every event at once.
          Passes say whether they were progressive, a key pass or both.
        </p>
      </Section>

      <Section id="clubs" title="Players who changed club">
        <p>
          A player card shows one club only, never two clubs&apos; numbers mixed. By default it is his current club; for
          an earlier club this season, add <Inline>club</Inline> with that club&apos;s slug. His options list the clubs
          he played for, with match counts:
        </p>
        <Code>{`${API_ORIGIN}/v1/player-defensive-map/daniel-munoz?club=crystal-palace`}</Code>
        <p>
          A signing who has not played for his new club yet gets a clear answer pointing at <Inline>club</Inline>, not his
          old club&apos;s numbers under the new club&apos;s name.
        </p>
      </Section>

      <Section id="fpl" title="FPL data">
        <p>
          For Premier League players there are two FPL cards, <Inline>player-fpl</Inline> (his Fantasy Premier League
          card, as on his page) and <Inline>fpl-price-board</Inline> (tonight&apos;s likely price changes), and four lists
          of numbers, from FPL&apos;s own published data, refreshed nightly:
        </p>
        <Table
          head={["List", "What it holds", "Filters"]}
          rows={[
            [<Inline key="a">/v1/fpl/injuries</Inline>, "Every flagged player, most-owned first: status, FPL's news, when it was added, chance of playing.", "position, club"],
            [<Inline key="b">/v1/fpl/price_changes</Inline>, "Real rises and falls, newest first, with old and new price.", "days (1 to 30, default 7), direction (all, rise, fall), position, club"],
            [<Inline key="c">/v1/fpl/fixtures</Inline>, "Each club's next gameweeks with FPL's difficulty, easiest run first.", "gameweeks (1 to 8, default 5), club"],
            [<Inline key="d">/v1/fpl/set_pieces</Inline>, "First and second choice for penalties, free kicks and corners.", "position, club"],
          ]}
        />
        <p>
          <Inline>position</Inline> is GKP, DEF, MID or FWD; <Inline>club</Inline> is an FPL short name (ARS) or the
          club&apos;s name. Lists stop at 60 rows and say how many there were; narrow with a filter for the rest.
        </p>
      </Section>

      <Section id="connector" title="The connector">
        <p>
          The connector lets an AI app use Flickstat for you. Ask in plain words, &ldquo;David Raya&apos;s save map
          against Man City, with his save from Haaland picked&rdquo;, and it finds the player and the match, picks the
          shot and returns the card as an image with its numbers and links.
        </p>
        <p>
          Its address is <Inline>{API_ORIGIN}/mcp/your-key</Inline>. It carries your key, so treat it like a password:
          do not post it, and regenerate your key if you have shared it by mistake.
        </p>
        <p className="text-label-medium text-text-primary">Adding it to Claude</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Open Claude&apos;s Settings, then Connectors.</li>
          <li>Choose Add custom connector, name it Flickstat, and paste your connector address.</li>
          <li>In a new chat, ask for a card. Claude asks before it uses a connector for the first time.</li>
        </ol>
        <p>
          Any app that supports MCP connectors by address works the same way: give it the address and it lists the
          tools.
        </p>
        <p className="text-label-medium text-text-primary">What it can do</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <Inline>find_player</Inline>, <Inline>find_match</Inline>, <Inline>find_team</Inline>: turn names into slugs,
            nicknames included (Spurs, Barça, Atleti).
          </li>
          <li>
            <Inline>get_options</Inline>: what a card&apos;s filters accept, and the single events it can open on.
          </li>
          <li>One tool per card, named after it (player_heatmap, team_goal_timing and so on), returning the image, the
            summary and the links.</li>
          <li>
            <Inline>fpl_injuries</Inline>, <Inline>fpl_price_changes</Inline>, <Inline>fpl_fixtures</Inline>,{" "}
            <Inline>fpl_set_pieces</Inline>: the FPL lists.
          </li>
        </ul>
        <p>Every tool call counts as one call against your daily {DAILY_LIMIT}.</p>
      </Section>

      <Section id="cards" title="Every card and filter">
        <p>
          The slug for each card is its player, match, team or league. Every filter is optional; leave it out for the
          card&apos;s default. Values that depend on the data (his matches, the zones he has, a shot id) are listed by
          that card&apos;s options.
        </p>
        {byEntity.map(({ entity, cards: list }) => (
          <div key={entity} className="space-y-2">
            <h3 className="pt-2 text-label-medium text-text-primary">
              {ENTITY_LABEL[entity]} · {list.length}
            </h3>
            {list.map((c) => (
              <details key={c.id} className="group rounded-[10px] border border-text-primary/[0.06] bg-text-primary/[0.015]">
                <summary className="flex cursor-pointer list-none items-baseline justify-between gap-3 px-4 py-3">
                  <span className="text-label-medium text-text-primary">{c.title}</span>
                  <span className="text-stat-xs text-text-primary/40">{c.id}</span>
                </summary>
                <div className="space-y-3 border-t border-text-primary/[0.06] px-4 py-3">
                  <p className="text-body-small text-text-muted">{c.description}</p>
                  <Code>{`${API_ORIGIN}/v1/${c.id}/${SLUGS[c.entity]}`}</Code>
                  {c.params.length > 0 ? (
                    <Table
                      head={["Filter", "What it does", "Values", "Default"]}
                      rows={c.params.map((p) => [
                        <Inline key="n">{p.name}</Inline>,
                        p.description,
                        p.values ? p.values.join(", ") : "from options",
                        p.default,
                      ])}
                    />
                  ) : (
                    <p className="text-body-small text-text-muted">No filters: the card has no controls.</p>
                  )}
                </div>
              </details>
            ))}
          </div>
        ))}
      </Section>

      <Section id="errors" title="Errors and limits">
        <Table
          head={["Status", "Meaning"]}
          rows={[
            [<Inline key="400">400</Inline>, "A filter value the card does not offer. The answer lists the values it does, so you can correct it."],
            [<Inline key="401">401</Inline>, "No key, or a key that is not valid (regenerated or revoked)."],
            [<Inline key="404">404</Inline>, "An unknown card or slug, or a card with nothing to show (a match not played yet, a player with no data for it)."],
            [<Inline key="429">429</Inline>, `The day's ${DAILY_LIMIT} calls are used. They reset at midnight UTC.`],
            [<Inline key="502">502</Inline>, "The image could not be drawn just now. Try again; the numbers and links still work."],
          ]}
        />
      </Section>

      <Section id="fair-use" title="Fair use">
        <p>
          Use the cards, images and numbers in your posts, articles, videos and apps; that is what they are for. Please
          keep the flickstat.com mark on images, and link to Flickstat where you can. Do not use the API to copy our data
          in bulk or to rebuild Flickstat elsewhere; the daily limit is there for that. Our{" "}
          <Link href="/terms" className="text-orange-500 hover:underline">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-orange-500 hover:underline">
            Privacy Policy
          </Link>{" "}
          apply.
        </p>
        <p>
          Questions, or need more than {DAILY_LIMIT} calls a day? Write to <PolicyEmail />.
        </p>
      </Section>
    </div>
  );
}
