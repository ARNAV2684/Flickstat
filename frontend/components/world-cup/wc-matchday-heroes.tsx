import Image from "next/image";
import Link from "next/link";
import { wcPlayerHref, WC_THEME } from "@/lib/constants/wc";
import { lightenIfVisible } from "@/lib/utils/match-colors";
import { StatCarousel } from "@/components/home/stat-carousel";
import { Shareable } from "@/components/ui/shareable";
import { ShotMapThumb } from "@/components/home/viz/shot-map-thumb";
import { PassMapThumb } from "@/components/home/viz/pass-map-thumb";
import { DefensiveActionsThumb } from "@/components/home/viz/defensive-actions-thumb";
import { SaveMapThumb } from "@/components/home/viz/save-map-thumb";
import {
  getWcPlayerShots,
  getWcPlayerPasses,
  getWcPlayerDefensiveActions,
  getWcPlayerTouchEvents,
} from "@/lib/queries/wc/player-analysis";
import type { Shot } from "@/types/feed";
import type { PassEvent, DefensiveAction, TouchEvent } from "@/types/player";
import type { WcHeroCard, WcHeroCategory } from "@/types/wc";

/**
 * Top Performers — the EPL "stat cards on top" idea ported to the WC, with
 * the same hero VISUALIZATION the EPL homepage cards carry: each performer's
 * event map sits on the left, the player photo + headline stat on the right.
 *
 * `get_wc_matchday_heroes` splits WHO wins a category from WHAT number is
 * shown:
 *   - Ranking key = the player's own last 3 finished matches, restricted to
 *     players who've played within the last 7 days of the tournament's most
 *     recent finished match (same recency window as the EPL "Gameweek Top X"
 *     RPCs). This is what makes it a FORM read: a keeper whose team was
 *     eliminated after the group stage — 3 good matches, then nothing —
 *     can't keep beating a keeper who's still playing and in form.
 *   - Displayed stat_value = the player's full TOURNAMENT total, always.
 *     The last-3 window only decides who qualifies; it never shrinks the
 *     headline number (a 7-goal scorer shows "7", not "4" just because 3 of
 *     those 7 goals fall outside their most recent 3 matches).
 *
 *   Top Scorer    → shot map      (goals, tournament total)
 *   Top Rated     → position-aware: keeper → save map · forward → shot map ·
 *                   defender → defensive map · midfielder → key-pass map,
 *                   and the headline number follows suit (saves / goals / …)
 *   Top Creator   → key-pass map
 *   Defensive Rock→ defensive-actions map
 *   Wall in Goal  → save map
 *
 * The event-map visualizations below (shot/pass/defensive/save) plot ALL of
 * the player's WC events regardless — only the ranking RPC is windowed.
 *
 * Data is the WC player-analysis layer (this player's BSD shots + WhoScored
 * events across all their WC matches), the same source the player page maps
 * use. Server-rendered + cached (wc / wc-player tags); renders nothing until
 * the first match's stats land, then fills in on the next pipeline revalidate.
 */

const CATEGORY_TITLE: Record<WcHeroCategory, string> = {
  scorer: "Top Scorer",
  rated: "Top Rated",
  creator: "Top Creator",
  defender: "Defensive Rock",
  keeper: "Wall in Goal",
};

// Requested display order: scorer → rated → creator → defender → keeper.
const ORDER: WcHeroCategory[] = ["scorer", "rated", "creator", "defender", "keeper"];

type VizData =
  | { kind: "shot"; shots: Shot[] }
  | { kind: "pass"; passes: PassEvent[] }
  | { kind: "defensive"; actions: DefensiveAction[] }
  | { kind: "save"; saves: TouchEvent[] };

type PosGroup = "keeper" | "defender" | "midfielder" | "forward";

function posGroup(pos: string | null): PosGroup {
  const s = (pos ?? "").toLowerCase();
  if (s.includes("keeper") || /\bgk\b/.test(s)) return "keeper";
  if (s.includes("back") || s.includes("defend") || /\b(cb|lb|rb|wb|df)\b/.test(s)) return "defender";
  if (s.includes("mid") || /\b(dm|cm|am|mf)\b/.test(s)) return "midfielder";
  return "forward";
}

/** Which map a card shows. For "rated" it follows the player's position. */
function vizKindFor(hero: WcHeroCard): VizData["kind"] {
  switch (hero.category) {
    case "scorer":
      return "shot";
    case "creator":
      return "pass";
    case "defender":
      return "defensive";
    case "keeper":
      return "save";
    case "rated": {
      const g = posGroup(hero.pos);
      return g === "keeper" ? "save" : g === "defender" ? "defensive" : g === "midfielder" ? "pass" : "shot";
    }
  }
}

async function loadViz(hero: WcHeroCard): Promise<VizData> {
  const id = hero.lens_wc_player_id;
  switch (vizKindFor(hero)) {
    case "shot":
      return { kind: "shot", shots: await getWcPlayerShots(id) };
    case "pass": {
      const passes = await getWcPlayerPasses(id);
      return { kind: "pass", passes: passes.filter((p) => p.is_key_pass && p.outcome === "Successful") };
    }
    case "defensive":
      return { kind: "defensive", actions: await getWcPlayerDefensiveActions(id) };
    case "save": {
      const touches = await getWcPlayerTouchEvents(id);
      return { kind: "save", saves: touches.filter((t) => t.event_type === "Save") };
    }
  }
}

function HeroViz({ data, colour }: { data: VizData; colour: string }) {
  switch (data.kind) {
    case "shot":
      return <ShotMapThumb shots={data.shots} colour={colour} />;
    case "pass":
      return <PassMapThumb passes={data.passes} colour={colour} />;
    case "defensive":
      return <DefensiveActionsThumb actions={data.actions} colour={colour} />;
    case "save":
      return <SaveMapThumb saves={data.saves} colour={colour} />;
  }
}

interface StatLine {
  value: string;
  label: string;
}

/**
 * Headline (+ secondary) stat for a card. "rated" shows a position-appropriate
 * count drawn from the viz events (saves / goals / actions / key passes) with
 * the WhoScored rating as the secondary; every other category keeps the stat
 * the RPC ranked it by.
 */
function statsFor(hero: WcHeroCard, data: VizData): { primary: StatLine; secondary?: StatLine } {
  if (hero.category === "rated") {
    const rating: StatLine = { value: hero.stat_value.toFixed(2), label: hero.stat_label || "Rating" };
    switch (data.kind) {
      case "save":
        return { primary: { value: String(data.saves.length), label: "Saves" }, secondary: rating };
      case "shot":
        return {
          primary: {
            value: String(data.shots.filter((s) => s.result === "Goal" && !s.is_own_goal).length),
            label: "Goals",
          },
          secondary: rating,
        };
      case "defensive":
        return { primary: { value: String(data.actions.length), label: "Def. Actions" }, secondary: rating };
      case "pass":
        return { primary: { value: String(data.passes.length), label: "Key Passes" }, secondary: rating };
    }
  }
  const isRating = /rat/i.test(hero.stat_label);
  return {
    primary: {
      value: isRating ? hero.stat_value.toFixed(2) : String(Math.round(hero.stat_value)),
      label: hero.stat_label,
    },
  };
}

function HeroCard({ hero, data }: { hero: WcHeroCard; data: VizData }) {
  const accent = lightenIfVisible(hero.nation_colour ?? WC_THEME.neutralAccent);
  const { primary, secondary } = statsFor(hero, data);

  const parts = hero.full_name.trim().split(/\s+/);
  const lastName = parts.length > 1 ? parts[parts.length - 1] : hero.full_name;
  const firstName = parts.length > 1 ? parts.slice(0, -1).join(" ") : "";
  const sub = [hero.pos, hero.country_name].filter(Boolean).join(" · ");

  const body = (
    <div
      className="relative h-full overflow-hidden rounded-[var(--radius-card)] border border-text-primary/[0.06] bg-text-primary/[0.018] transition-colors hover:bg-text-primary/[0.025]"
      style={{ background: `linear-gradient(135deg, ${accent}14, transparent 60%)` }}
    >
      <div className="relative p-4">
        {/* Category tag */}
        <p className="mb-3 font-mono text-[10px] uppercase tracking-[2px] text-text-primary/30">
          {CATEGORY_TITLE[hero.category]}
        </p>

        {/* viz-dominant 2-col, mirroring the EPL stat card */}
        <div className="flex items-start gap-3">
          {/* Left: hero map */}
          <div className="flex-[1.25] min-w-0" style={{ aspectRatio: "360 / 220" }}>
            <HeroViz data={data} colour={accent} />
          </div>

          {/* Right: identity + stats */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="mb-2 flex items-start gap-2">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-text-primary/[0.05] bg-text-primary/[0.03]">
                {hero.photo_url ? (
                  // unoptimized + crossOrigin: the card is wrapped in <Shareable>,
                  // which captures it to a PNG via html-to-image. Serving the
                  // Supabase URL directly (not via /_next/image) and tagging the
                  // request CORS keeps the export canvas un-tainted so the photo
                  // survives the snapshot — same fix the EPL stat cards carry.
                  <Image src={hero.photo_url} alt={hero.full_name} fill sizes="48px" className="object-cover" unoptimized crossOrigin="anonymous" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-lg font-black text-text-primary/20">
                    {hero.full_name.charAt(0)}
                  </div>
                )}
              </div>
              <div className="min-w-0 pt-0.5">
                {firstName && (
                  <p className="truncate text-[10px] font-medium tracking-wide text-text-primary/35">{firstName}</p>
                )}
                <p className="truncate text-[16px] font-black leading-tight tracking-tight text-text-primary/90">
                  {lastName}
                </p>
              </div>
            </div>

            {sub && (
              <div className="flex min-w-0 items-center gap-1.5">
                {hero.nation_badge && (
                  <Image src={hero.nation_badge} alt="" width={13} height={13} className="shrink-0 object-contain" unoptimized crossOrigin="anonymous" />
                )}
                <p className="truncate text-[11px] text-text-primary/30">{sub}</p>
              </div>
            )}

            <div className="mt-auto flex gap-5 pt-3">
              <div>
                <p className="font-mono text-[26px] font-black leading-none" style={{ color: accent }}>
                  {primary.value}
                </p>
                <p className="mt-1 font-mono text-[9.5px] uppercase tracking-wide text-text-primary/35">{primary.label}</p>
              </div>
              {secondary && (
                <div>
                  <p className="font-mono text-[26px] font-black leading-none text-text-primary/55">{secondary.value}</p>
                  <p className="mt-1 font-mono text-[9.5px] uppercase tracking-wide text-text-primary/35">
                    {secondary.label}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom accent */}
      <div
        className="h-[2px]"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}33, transparent)` }}
      />
    </div>
  );

  const card = hero.slug ? (
    <Link href={wcPlayerHref(hero.slug)} className="block h-full">
      {body}
    </Link>
  ) : (
    <div className="h-full">{body}</div>
  );

  // Share / download — same affordance the EPL stat cards carry. <Shareable>
  // overlays a bottom-right share button that snapshots the card to a PNG
  // (native share sheet on mobile, download on desktop) with a flickstat.com
  // watermark + an export-only context header.
  const title = CATEGORY_TITLE[hero.category];
  const slug = hero.slug ?? hero.normalized_name?.replace(/ /g, "-") ?? "player";

  return (
    <Shareable
      filename={`flickstat-wc-${hero.category}-${slug}`}
      shareTitle={`${title} · ${hero.full_name} — FlickStat`}
      exportContext={
        <>
          <span>World Cup 2026</span>
          <span>·</span>
          <span>{title}</span>
        </>
      }
    >
      {card}
    </Shareable>
  );
}

export async function WcMatchdayHeroes({ heroes }: { heroes: WcHeroCard[] }) {
  if (heroes.length === 0) return null;

  // Requested display order; any unknown/extra categories are appended.
  const ordered: WcHeroCard[] = [];
  for (const cat of ORDER) {
    const h = heroes.find((x) => x.category === cat);
    if (h) ordered.push(h);
  }
  for (const h of heroes) if (!ordered.includes(h)) ordered.push(h);

  const vizData = await Promise.all(ordered.map(loadViz));

  return (
    <section>
      <p className="mb-3 px-0.5 font-mono text-[10px] uppercase tracking-[2.5px] text-text-primary/25">
        Top Performers
      </p>
      <StatCarousel>
        {ordered.map((h, i) => (
          <HeroCard key={h.category} hero={h} data={vizData[i]} />
        ))}
      </StatCarousel>
    </section>
  );
}
