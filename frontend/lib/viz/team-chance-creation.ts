import "server-only";

import { getTeamChanceCreation } from "@/lib/queries/team";
import { COL_LABEL, LANE_LABEL, ROW_LABEL, applyFilters, colOf, laneOf, matchesType, rowOf, zoneKey, type ChanceType, type ChanceView } from "@/components/team/team-chance-model";
import type { Chance, ChanceCreation } from "@/types/team";
import { bad, type VizResult } from "./common";
import { nameSlug } from "./match-common";
import { loadTeam } from "./team-common";

/* ═══════════════════════════════════════════════════════════
   TEAM CHANCE CREATION. Every control the card shows
   (components/team/team-chance-creation.tsx):

     season   the team page's season switcher
     type     all, open (open play), set (set pieces)
     view     zones (the grid heat) or dots (every key pass)
     lane     left, centre or right, as the channel bars
     zone     one grid cell, as tapping it does: row and column in the
              card's words (in-the-box-left-centre)
     creator  one creator, as tapping him in the list does (by name)
     chance   ONE key pass, picked in the dots view as tapping it does:
              <match slug>/<minute>/<creator>. Picking one opens the dots
              view, as only there can a chance be tapped.

   The model's filters and names are the card's own (a plain module).
   ═══════════════════════════════════════════════════════════ */

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const CHANCE_TYPES = ["all", "open", "set"] as const satisfies readonly ChanceType[];
export const CHANCE_VIEWS = ["zones", "dots"] as const satisfies readonly ChanceView[];
export const CHANCE_LANES = LANE_LABEL.map(slug);
const zoneSlugOf = (c: Chance) => `${slug(ROW_LABEL[rowOf(c)])}-${slug(COL_LABEL[colOf(c)])}`;
const keyFromSlug = new Map<string, string>();
for (let r = 0; r < ROW_LABEL.length; r++) for (let c = 0; c < COL_LABEL.length; c++) keyFromSlug.set(`${slug(ROW_LABEL[r])}-${slug(COL_LABEL[c])}`, `${r}-${c}`);
export const CHANCE_ZONES = [...keyFromSlug.keys()];

export interface ChanceCreationData {
  context: string[];
  team: { slug: string; name: string };
  season: { startYear: number };
  filters: Record<string, string | number | null>;
  options: {
    season: number[];
    type: readonly string[];
    view: readonly string[];
    lane: string[];
    zone: string[];
    creator: { value: string; name: string; chances: number }[];
    chance: { value: string; opponent: string; minute: number; creator: string | null; outcome: string | null; xg: number | null }[];
  };
  summary: { chances: number; ofSeason: number; goals: number; xg: number; picked: string | null };
  props: {
    data: ChanceCreation;
    teamName: string;
    teamColour: string;
    seasonLabel: string;
    competitionName: string;
    initial: { type: ChanceType; view: ChanceView; lane: number | null; zone: string | null; creator: number | null; picked: number | null };
  };
  dataVersion: string;
}

export async function loadTeamChanceCreation(
  teamSlug: string,
  params: { season?: string; type?: string; view?: string; lane?: string; zone?: string; creator?: string; chance?: string },
): Promise<VizResult<ChanceCreationData>> {
  const loaded = await loadTeam(teamSlug, params.season);
  if (!loaded.ok) return loaded;
  const t = loaded.data;
  const data = await getTeamChanceCreation(t.team.lens_team_id, t.scope);
  if (!data || data.chances.length === 0) return { ok: false, status: 404, error: `${t.team.name} has no chance data for ${t.seasonLabel}.` };

  const type = (params.type ?? "all") as ChanceType;
  if (!CHANCE_TYPES.includes(type as (typeof CHANCE_TYPES)[number])) return bad("type", type, CHANCE_TYPES);
  let view = (params.view ?? "zones") as ChanceView;
  if (!CHANCE_VIEWS.includes(view as (typeof CHANCE_VIEWS)[number])) return bad("view", view, CHANCE_VIEWS);
  const laneIdx = params.lane ? CHANCE_LANES.indexOf(params.lane) : null;
  if (laneIdx === -1) return bad("lane", params.lane!, CHANCE_LANES);

  /* Creators: only those with chances under this type, busiest first. */
  const ofType = data.chances.filter((c) => matchesType(c, type));
  const tally = new Map<number, number>();
  for (const c of ofType) if (c.c !== null) tally.set(c.c, (tally.get(c.c) ?? 0) + 1);
  const creators = [...tally.entries()].sort((a, b) => b[1] - a[1]).map(([i, n]) => ({ value: nameSlug(data.creators[i]), name: data.creators[i], chances: n, i }));
  const creator = params.creator ? creators.find((c) => c.value === params.creator) ?? null : null;
  if (params.creator && !creator) return bad("creator", params.creator, creators.map((c) => c.value));

  /* Zones: cells with chances under type and creator, as the grid heat. */
  const base = ofType.filter((c) => creator === null || c.c === creator.i);
  const liveZones = CHANCE_ZONES.filter((z) => base.some((c) => zoneKey(c) === keyFromSlug.get(z)));
  const zoneKeyParam = params.zone ? keyFromSlug.get(params.zone) ?? null : null;
  if (params.zone && (!zoneKeyParam || !liveZones.includes(params.zone))) return bad("zone", params.zone, liveZones);

  const filters = { type, lane: laneIdx, zone: zoneKeyParam, creator: creator?.i ?? null };
  const selected = applyFilters(data.chances, filters);

  /* One chance: <match slug>/<minute>/<creator>, among those shown. */
  const idOf = (c: Chance) => `${data.matches[c.m]?.match_slug ?? c.m}/${c.minute}/${c.c !== null ? nameSlug(data.creators[c.c]) : "unknown"}`;
  let pickedIdx: number | null = null;
  if (params.chance) {
    const hit = selected.find((c) => idOf(c) === params.chance);
    if (!hit) return bad("chance", params.chance, selected.slice(0, 40).map(idOf));
    pickedIdx = data.chances.indexOf(hit);
    view = "dots";
  }
  const picked = pickedIdx === null ? null : data.chances[pickedIdx];

  return {
    ok: true,
    data: {
      context: t.context,
      team: { slug: t.slug, name: t.team.name },
      season: { startYear: t.season.season_start_year },
      filters: { season: t.season.season_start_year, type, view, lane: params.lane ?? null, zone: params.zone ?? null, creator: creator?.value ?? null, chance: picked ? idOf(picked) : null },
      options: {
        season: t.seasons.map((s) => s.season_start_year),
        type: CHANCE_TYPES,
        view: CHANCE_VIEWS,
        lane: CHANCE_LANES,
        zone: liveZones,
        creator: creators.map(({ value, name, chances }) => ({ value, name, chances })),
        chance: selected.slice(0, 200).map((c) => ({ value: idOf(c), opponent: data.matches[c.m]?.opponent ?? "", minute: c.minute, creator: c.c !== null ? data.creators[c.c] : null, outcome: c.outcome, xg: c.xg })),
      },
      summary: {
        chances: selected.length,
        ofSeason: data.chances.length,
        goals: selected.filter((c) => c.outcome === "goal").length,
        xg: Math.round(selected.reduce((n, c) => n + (c.xg ?? 0), 0) * 100) / 100,
        picked: picked
          ? `${picked.c !== null ? data.creators[picked.c] : "Unknown"} v ${data.matches[picked.m]?.opponent ?? "?"} ${picked.minute}', ${picked.outcome ?? "no shot"}${picked.xg != null ? `, ${picked.xg.toFixed(2)} xG` : ""}, ${LANE_LABEL[laneOf(picked)]} lane`
          : null,
      },
      props: {
        data,
        teamName: t.team.name,
        teamColour: t.colour,
        seasonLabel: t.seasonLabel,
        competitionName: t.competitionName,
        initial: { type, view, lane: laneIdx, zone: zoneKeyParam, creator: creator?.i ?? null, picked: pickedIdx },
      },
      dataVersion: `${data.chances.length}:${data.matches.length}`,
    },
  };
}
