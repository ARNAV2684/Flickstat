/**
 * Placeholder datasets for the four top-5 leagues that aren't ingested yet
 * (La Liga, Bundesliga, Serie A, Ligue 1).
 *
 * Every home-page section that is "comparative within a closed set" now carries
 * a league filter, so switching away from the Premier League needs *something*
 * to compare. These are that something: real club rosters and identity colours,
 * with standings / form / xG / scorers / scatter numbers synthesised from a
 * seeded PRNG so they look like a season in progress.
 *
 * Rules this file follows, so the placeholders never lie:
 * - **Deterministic.** A seeded PRNG (never Math.random) — same output on server
 *   and client, so no hydration mismatch and no reshuffling between renders.
 * - **Internally consistent.** Points derive from W/D/L, xG derives from the
 *   same goals the table shows, the scatter's players play for teams that exist
 *   in that league's table. Nothing contradicts anything else on the page.
 * - **Visibly not real.** `badge_url`/`photo_url` are null (components already
 *   fall back to a name or initial), and every section renders a "Sample data"
 *   marker plus inert links while a placeholder league is selected.
 *
 * When a league's real ingest lands, delete its roster entry here and feed the
 * live query in — the components read one shape either way.
 */

import type { StandingsRow, FormTableRow, XgTableRow } from "@/types/team";
import type { PlayerWithStats, SeasonScatterPlayer } from "@/types/player";
import type { LeagueId } from "@/lib/constants/leagues";

export type PlaceholderLeagueId = Exclude<LeagueId, "premier-league">;

/** Matches played by every team — mid-season, so the numbers read as live. */
const PLAYED = 24;

/* ══════════════════════════════════════════════════════════════════════
   Deterministic PRNG — FNV-1a seed + mulberry32
   ══════════════════════════════════════════════════════════════════════ */

function seedFrom(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/* ══════════════════════════════════════════════════════════════════════
   Rosters — listed roughly in expected finishing order, which the generator
   reads as "strength". Colours are each club's identity primary.
   ══════════════════════════════════════════════════════════════════════ */

interface Club {
  name: string;
  colour: string;
}

const ROSTERS: Record<PlaceholderLeagueId, Club[]> = {
  "la-liga": [
    { name: "Real Madrid",       colour: "#FEBE10" },
    { name: "Barcelona",         colour: "#A50044" },
    { name: "Atlético Madrid",   colour: "#CB3524" },
    { name: "Athletic Club",     colour: "#EE2523" },
    { name: "Villarreal",        colour: "#E2B007" },
    { name: "Real Betis",        colour: "#00954C" },
    { name: "Real Sociedad",     colour: "#0067B1" },
    { name: "Sevilla",           colour: "#D9042B" },
    { name: "Valencia",          colour: "#F18E00" },
    { name: "Celta Vigo",        colour: "#5BA3D0" },
    { name: "Girona",            colour: "#D6001C" },
    { name: "Rayo Vallecano",    colour: "#E53027" },
    { name: "Osasuna",           colour: "#0A346F" },
    { name: "Mallorca",          colour: "#E20613" },
    { name: "Getafe",            colour: "#005999" },
    { name: "Espanyol",          colour: "#007FC8" },
    { name: "Alavés",            colour: "#0761AF" },
    { name: "Elche",             colour: "#00963F" },
    { name: "Levante",           colour: "#003DA5" },
    { name: "Real Oviedo",       colour: "#005BAC" },
  ],
  bundesliga: [
    { name: "Bayern München",       colour: "#DC052D" },
    { name: "Bayer Leverkusen",     colour: "#E32221" },
    { name: "Borussia Dortmund",    colour: "#E5C100" },
    { name: "RB Leipzig",           colour: "#DD0741" },
    { name: "Eintracht Frankfurt",  colour: "#E1000F" },
    { name: "VfB Stuttgart",        colour: "#E32219" },
    { name: "SC Freiburg",          colour: "#E2001A" },
    { name: "Werder Bremen",        colour: "#1D9053" },
    { name: "Borussia M'gladbach",  colour: "#00A94D" },
    { name: "VfL Wolfsburg",        colour: "#65B32E" },
    { name: "Mainz 05",             colour: "#C3141E" },
    { name: "FC Augsburg",          colour: "#BA3733" },
    { name: "Union Berlin",         colour: "#EB1923" },
    { name: "TSG Hoffenheim",       colour: "#1C63B7" },
    { name: "FC St. Pauli",         colour: "#A05A2C" },
    { name: "1. FC Heidenheim",     colour: "#E30613" },
    { name: "1. FC Köln",           colour: "#ED1C24" },
    { name: "Hamburger SV",         colour: "#0A54A1" },
  ],
  "serie-a": [
    { name: "Inter",        colour: "#0068A8" },
    { name: "Napoli",       colour: "#12A0D7" },
    { name: "Milan",        colour: "#FB090B" },
    { name: "Atalanta",     colour: "#1E71B8" },
    { name: "Juventus",     colour: "#5B5B5B" },
    { name: "Roma",         colour: "#8E1F2F" },
    { name: "Lazio",        colour: "#5FBEE4" },
    { name: "Fiorentina",   colour: "#482E92" },
    { name: "Bologna",      colour: "#1A2F48" },
    { name: "Torino",       colour: "#881600" },
    { name: "Como",         colour: "#005CA9" },
    { name: "Udinese",      colour: "#8E9095" },
    { name: "Genoa",        colour: "#B5121B" },
    { name: "Cagliari",     colour: "#B01B2E" },
    { name: "Verona",       colour: "#133A6F" },
    { name: "Parma",        colour: "#E0B500" },
    { name: "Lecce",        colour: "#C9A227" },
    { name: "Sassuolo",     colour: "#00A752" },
    { name: "Pisa",         colour: "#00529F" },
    { name: "Cremonese",    colour: "#C8102E" },
  ],
  "ligue-1": [
    { name: "Paris Saint-Germain", colour: "#0B5BA0" },
    { name: "Marseille",           colour: "#2FAEE0" },
    { name: "Monaco",              colour: "#E63329" },
    { name: "Lille",               colour: "#E01E13" },
    { name: "Lyon",                colour: "#3B5BA5" },
    { name: "Nice",                colour: "#C8102E" },
    { name: "Lens",                colour: "#E2C000" },
    { name: "Rennes",              colour: "#E23E2F" },
    { name: "Strasbourg",          colour: "#0B4EA2" },
    { name: "Toulouse",            colour: "#7B2D82" },
    { name: "Nantes",              colour: "#D9B300" },
    { name: "Brest",               colour: "#D40027" },
    { name: "Auxerre",             colour: "#005BAA" },
    { name: "Angers",              colour: "#6E6E6E" },
    { name: "Le Havre",            colour: "#1A4E9E" },
    { name: "Metz",                colour: "#9E2B3A" },
    { name: "Paris FC",            colour: "#0A5CA8" },
    { name: "Lorient",             colour: "#F5810B" },
  ],
};

/* ══════════════════════════════════════════════════════════════════════
   Table generation
   ══════════════════════════════════════════════════════════════════════ */

// Combining-mark range written as an escaped RegExp so the source stays plain
// ASCII (a literal U+0300–U+036F class is invisible and easy to mangle).
const DIACRITICS = new RegExp("[\\u0300-\\u036f]", "g");

const teamSlug = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFD")
    .replace(DIACRITICS, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

interface Record_ {
  club: Club;
  id: string;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

/** Season records for a league — the single source every table derives from. */
function buildRecords(league: PlaceholderLeagueId): Record_[] {
  const clubs = ROSTERS[league];
  const rand = mulberry32(seedFrom(`records:${league}`));

  const records = clubs.map((club, i) => {
    // 1 at the top of the roster, 0 at the bottom.
    const strength = clubs.length > 1 ? 1 - i / (clubs.length - 1) : 1;
    const jitter = () => rand() * 2 - 1;

    const won = clamp(Math.round(3 + strength * 14 + jitter() * 1.6), 0, PLAYED);
    // Draws peak mid-table, where sides are closest in quality.
    const drawShape = 1 - Math.abs(strength - 0.5) * 2;
    const drawn = clamp(
      Math.round(3 + drawShape * 4 + jitter() * 1.4),
      0,
      PLAYED - won,
    );
    const lost = PLAYED - won - drawn;

    const gf = Math.round(16 + strength * 41 + jitter() * 4);
    const ga = Math.round(50 - strength * 33 + jitter() * 4);

    return {
      club,
      id: `sample-${league}-${i}`,
      won,
      drawn,
      lost,
      gf,
      ga,
      points: won * 3 + drawn,
    };
  });

  // Jitter can reorder the roster — sort into a real table.
  return records.sort(
    (a, b) => b.points - a.points || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf,
  );
}

function buildStandings(league: PlaceholderLeagueId): StandingsRow[] {
  return buildRecords(league).map((r, i) => ({
    team_name: r.club.name,
    lens_team_id: r.id,
    badge_url: null,
    colour_primary: r.club.colour,
    normalized_name: teamSlug(r.club.name),
    played: PLAYED,
    won: r.won,
    drawn: r.drawn,
    lost: r.lost,
    gf: r.gf,
    ga: r.ga,
    gd: r.gf - r.ga,
    points: r.points,
    position: i + 1,
  }));
}

function buildFormTable(league: PlaceholderLeagueId): FormTableRow[] {
  const records = buildRecords(league);
  const rand = mulberry32(seedFrom(`form:${league}`));

  const rows = records.map((r) => {
    // Result odds track the team's actual season split, so a 3rd-placed side
    // can still be on a bad run without the form guide contradicting the table.
    const pWin = r.won / PLAYED;
    const pDraw = r.drawn / PLAYED;

    // Newest first, matching the real RPC — FormTable reverses for display.
    const form = Array.from({ length: 5 }, () => {
      const roll = rand();
      if (roll < pWin) return "W";
      if (roll < pWin + pDraw) return "D";
      return "L";
    }).join("");

    const formPoints = form
      .split("")
      .reduce((sum, c) => sum + (c === "W" ? 3 : c === "D" ? 1 : 0), 0);

    return {
      team_name: r.club.name,
      lens_team_id: r.id,
      badge_url: null,
      colour_primary: r.club.colour,
      normalized_name: teamSlug(r.club.name),
      form,
      form_points: formPoints,
    };
  });

  return rows.sort((a, b) => b.form_points - a.form_points);
}

function buildXgTable(league: PlaceholderLeagueId): XgTableRow[] {
  const records = buildRecords(league);
  const rand = mulberry32(seedFrom(`xg:${league}`));

  const rows = records.map((r) => {
    // xG sits within ~±15% of actual goals — that gap is the whole story the
    // section tells (over/underperformance), so it has to be small but real.
    const xgFor = Math.round(r.gf * (0.86 + rand() * 0.28) * 10) / 10;
    const xgAgainst = Math.round(r.ga * (0.86 + rand() * 0.28) * 10) / 10;

    return {
      team_name: r.club.name,
      lens_team_id: r.id,
      badge_url: null,
      colour_primary: r.club.colour,
      normalized_name: teamSlug(r.club.name),
      xg_for: xgFor,
      xg_against: xgAgainst,
      xg_diff: Math.round((xgFor - xgAgainst) * 10) / 10,
      goals_for: r.gf,
      goals_against: r.ga,
      goals_diff: r.gf - r.ga,
      matches_played: PLAYED,
    };
  });

  return rows.sort((a, b) => b.xg_diff - a.xg_diff);
}

/* ══════════════════════════════════════════════════════════════════════
   Players
   ══════════════════════════════════════════════════════════════════════ */

/** Headline scorers — real names so the leaderboard reads as that league. */
const SCORERS: Record<PlaceholderLeagueId, { name: string; team: string }[]> = {
  "la-liga": [
    { name: "Kylian Mbappé",     team: "Real Madrid" },
    { name: "Robert Lewandowski", team: "Barcelona" },
    { name: "Julián Álvarez",    team: "Atlético Madrid" },
    { name: "Lamine Yamal",      team: "Barcelona" },
    { name: "Oihan Sancet",      team: "Athletic Club" },
    { name: "Vinícius Júnior",   team: "Real Madrid" },
    { name: "Ayoze Pérez",       team: "Villarreal" },
    { name: "Antony",            team: "Real Betis" },
  ],
  bundesliga: [
    { name: "Harry Kane",         team: "Bayern München" },
    { name: "Serhou Guirassy",    team: "Borussia Dortmund" },
    { name: "Patrik Schick",      team: "Bayer Leverkusen" },
    { name: "Michael Olise",      team: "Bayern München" },
    { name: "Jonathan Burkardt",  team: "Eintracht Frankfurt" },
    { name: "Ermedin Demirović",  team: "VfB Stuttgart" },
    { name: "Tim Kleindienst",    team: "Borussia M'gladbach" },
    { name: "Marcel Sabitzer",    team: "Borussia Dortmund" },
  ],
  "serie-a": [
    { name: "Marcus Thuram",      team: "Inter" },
    { name: "Mateo Retegui",      team: "Atalanta" },
    { name: "Rafael Leão",        team: "Milan" },
    { name: "Romelu Lukaku",      team: "Napoli" },
    { name: "Moise Kean",         team: "Fiorentina" },
    { name: "Dušan Vlahović",     team: "Juventus" },
    { name: "Paulo Dybala",       team: "Roma" },
    { name: "Riccardo Orsolini",  team: "Bologna" },
  ],
  "ligue-1": [
    { name: "Ousmane Dembélé",    team: "Paris Saint-Germain" },
    { name: "Mason Greenwood",    team: "Marseille" },
    { name: "Bradley Barcola",    team: "Paris Saint-Germain" },
    { name: "Folarin Balogun",    team: "Monaco" },
    { name: "Georges Mikautadze", team: "Lyon" },
    { name: "Amine Gouiri",       team: "Marseille" },
    { name: "Hamza Igamane",      team: "Lille" },
    { name: "Ludovic Ajorque",    team: "Brest" },
  ],
};

/**
 * Surname pools for the scatter's supporting cast, kept native per league.
 * Paired with the initials below to build a squad-sized population — the live
 * PL scatter plots ~450 players, so a couple of dozen dots would read as a
 * broken chart rather than a league.
 */
const SURNAMES: Record<PlaceholderLeagueId, string[]> = {
  "la-liga": [
    "Fernandez", "Molina", "Torres", "Ruiz", "Blanco", "Navas", "Cabrera",
    "Herrera", "Vega", "Delgado", "Ibanez", "Cardona", "Pena", "Sanz",
    "Aguirre", "Bustos", "Marin", "Castano", "Quintero", "Serrano",
    "Etxeberria", "Lozano", "Mendes", "Coelho", "Bermudez", "Prieto",
    "Otero", "Lillo", "Villar", "Carrasco", "Sarabia", "Munoz",
  ],
  bundesliga: [
    "Brandt", "Baumgartner", "Grimaldo", "Hofmann", "Malen", "Schade",
    "Kramaric", "Gross", "Ducksch", "Oztunali", "Henrichs", "Kabar",
    "Chabot", "Baku", "Osterhage", "Weiper", "Amiri", "Nartey", "Ngoumou",
    "Bulter", "Schlotterbeck", "Kohr", "Skhiri", "Larsson", "Reitz",
    "Bernardo", "Kleindienst", "Fuhrich", "Stiller", "Undav", "Kaufmann",
    "Wagner",
  ],
  "serie-a": [
    "Barella", "Dimarco", "Esposito", "Pellegrini", "Bastoni", "Politano",
    "Scamacca", "Frattesi", "Koopmeiners", "Zaccagni", "Cambiaghi", "Soule",
    "Castellanos", "Nicolussi", "Thorstvedt", "Zortea", "Odgaard", "Ndoye",
    "Athekame", "Cambiaso", "Ferguson", "Sulemana", "Cancellieri", "Fabbian",
    "Bonfanti", "Locatelli", "Ricci", "Colpani", "Baldanzi", "Vitinha",
    "Gineitis", "Pafundi",
  ],
  "ligue-1": [
    "Zaire-Emery", "Rabiot", "Kondogbia", "Akliouche", "Bakwa", "Le Fee",
    "Cherki", "Mbemba", "Fofana", "Nzola", "Blas", "Diomande", "Doue",
    "Boyomo", "Guilavogui", "Sildillia", "Traore", "Diakite", "Amdouni",
    "Merlin", "Kabore", "Chavalerin", "Ganago", "Bamba", "Rey", "Nadje",
    "Ouattara", "Sima", "Magnetti", "Lepenant", "Danley", "Sylla",
  ],
};

/**
 * First initials, so one surname pool can populate several squads without
 * every dot being a unique invented surname. Repeats across clubs are what a
 * real league looks like anyway.
 */
const INITIALS: Record<PlaceholderLeagueId, string[]> = {
  "la-liga": ["A", "J", "M", "D", "P", "I", "C", "R"],
  bundesliga: ["L", "F", "M", "T", "J", "N", "S", "K"],
  "serie-a": ["N", "F", "S", "L", "A", "M", "G", "R"],
  "ligue-1": ["W", "N", "K", "A", "F", "M", "T", "V"],
};

/** Supporting-cast size per placeholder league — squad-depth, like the PL set. */
const SUPPORTING_CAST = 176;

const POSITION_MIX: { cat: "GK" | "DEF" | "MID" | "FWD"; raw: string }[] = [
  { cat: "FWD", raw: "Forward" },
  { cat: "MID", raw: "Midfielder" },
  { cat: "MID", raw: "Attacking Midfielder" },
  { cat: "DEF", raw: "Defender" },
  { cat: "DEF", raw: "Full Back" },
  { cat: "GK", raw: "Goalkeeper" },
];

function buildScorers(league: PlaceholderLeagueId): PlayerWithStats[] {
  const clubs = ROSTERS[league];
  const rand = mulberry32(seedFrom(`scorers:${league}`));

  return SCORERS[league].map((s, i) => {
    const club = clubs.find((c) => c.name === s.team) ?? clubs[0];
    const goals = Math.max(3, Math.round(19 - i * 1.9 - rand() * 1.4));
    const minutes = Math.round(1500 + rand() * 620);

    return {
      lens_player_id: `sample-${league}-scorer-${i}`,
      name: s.name,
      normalized_name: teamSlug(s.name),
      position: "Forward",
      photo_url: null,
      cutout_url: null,
      player_id_us: null,
      goals_us: goals,
      assists_us: Math.round(rand() * 7),
      games_us: Math.round(minutes / 82),
      minutes_us: minutes,
      npxg_us: Math.round((goals * (0.78 + rand() * 0.34)) * 10) / 10,
      xa_us: Math.round(rand() * 60) / 10,
      npg_us: Math.max(0, goals - Math.round(rand() * 3)),
      xg_chain_us: Math.round((goals * 1.4 + rand() * 6) * 10) / 10,
      xg_buildup_us: Math.round(rand() * 90) / 10,
      key_passes_us: Math.round(14 + rand() * 40),
      player_id_ws: null,
      overall_rating_ws: Math.round((6.8 + rand() * 1.1) * 100) / 100,
      team_name_ws: club.name,
      season_stats_ws: null,
      nationality_ws: null,
      age_ws: null,
      height_ws: null,
      positions_ws: null,
      dob_ws: null,
      market_value_tm: null,
      badge_url: null,
      colour_primary: club.colour,
      colour_secondary: null,
      team_name: club.name,
    };
  });
}

function buildScatter(league: PlaceholderLeagueId): SeasonScatterPlayer[] {
  const clubs = ROSTERS[league];
  const rand = mulberry32(seedFrom(`scatter:${league}`));
  const players: SeasonScatterPlayer[] = [];

  const push = (
    name: string,
    club: Club,
    pos: (typeof POSITION_MIX)[number],
    /** 0–1 quality dial: drives minutes, output and value together. */
    quality: number,
  ) => {
    // Squad depth: most players are rotation, a minority are ever-presents.
    // Skewing low keeps the min-minutes slider meaningful instead of every
    // dot clearing the 450' default.
    const minutes = Math.round(180 + quality * quality * 2050 + rand() * 320);
    const attacking = pos.cat === "FWD" ? 1 : pos.cat === "MID" ? 0.55 : pos.cat === "DEF" ? 0.15 : 0.02;
    const goals = Math.round(quality * attacking * 17 * (0.55 + rand() * 0.9));
    const npg = Math.max(0, goals - (goals > 8 ? Math.round(rand() * 3) : 0));
    const assists = Math.round(quality * (attacking * 0.7 + 0.2) * 11 * (0.4 + rand()));

    players.push({
      lens_player_id: `sample-${league}-p${players.length}`,
      name,
      photo_url: null,
      cutout_url: null,
      position_raw: pos.raw,
      position_cat: pos.cat,
      team_name: club.name,
      badge_url: null,
      logo_url: null,
      colour_primary: club.colour,
      colour_secondary: null,
      market_value_eur: Math.round((2 + quality * 118) * (0.6 + rand() * 0.8)) * 1_000_000,
      games_us: Math.round(minutes / 84),
      minutes_us: minutes,
      goals_us: goals,
      npg_us: npg,
      assists_us: assists,
      npxg_us: Math.round(npg * (0.75 + rand() * 0.45) * 10) / 10 + Math.round(rand() * 12) / 10,
      xa_us: Math.round((assists * (0.7 + rand() * 0.6) + rand()) * 10) / 10,
      key_passes_us: Math.round(quality * 52 * (0.35 + rand())),
      xg_chain_us: Math.round((goals + assists + 2 + rand() * 9) * 10) / 10,
      xg_buildup_us: Math.round((1 + quality * 9 + rand() * 4) * 10) / 10,
      yellow_cards_us: Math.round(rand() * 8),
      red_cards_us: rand() > 0.93 ? 1 : 0,
      overall_rating_ws: Math.round((6.15 + quality * 1.5 + rand() * 0.3) * 100) / 100,
    });
  };

  // Headline scorers first — the recognisable dots you'd go looking for.
  SCORERS[league].forEach((s, i) => {
    const club = clubs.find((c) => c.name === s.team) ?? clubs[0];
    push(s.name, club, POSITION_MIX[0], 0.98 - i * 0.045);
  });

  // Supporting cast — a squad's worth per club, so the team filter has real
  // options and the plot has the density of an actual league.
  const surnames = SURNAMES[league];
  const initials = INITIALS[league];

  for (let i = 0; i < SUPPORTING_CAST; i++) {
    const clubIndex = i % clubs.length;
    const club = clubs[clubIndex];
    // Squad quality tapers with league position, with real spread inside it.
    const clubQuality = 1 - clubIndex / clubs.length;
    const name = `${initials[Math.floor(i / surnames.length) % initials.length]}. ${
      surnames[i % surnames.length]
    }`;

    push(
      name,
      club,
      POSITION_MIX[(i + 1) % POSITION_MIX.length],
      clamp(clubQuality * 0.7 + rand() * 0.32, 0.05, 0.97),
    );
  }

  return players;
}

/* ══════════════════════════════════════════════════════════════════════
   Public API — built once at module load, so every section reads the same
   numbers and re-renders never reshuffle the tables.
   ══════════════════════════════════════════════════════════════════════ */

export interface DummyLeagueData {
  standings: StandingsRow[];
  formTable: FormTableRow[];
  xgTable: XgTableRow[];
  scorers: PlayerWithStats[];
  scatter: SeasonScatterPlayer[];
}

const PLACEHOLDER_LEAGUES: PlaceholderLeagueId[] = [
  "la-liga",
  "bundesliga",
  "serie-a",
  "ligue-1",
];

export const DUMMY_LEAGUES: Record<PlaceholderLeagueId, DummyLeagueData> =
  Object.fromEntries(
    PLACEHOLDER_LEAGUES.map((id) => [
      id,
      {
        standings: buildStandings(id),
        formTable: buildFormTable(id),
        xgTable: buildXgTable(id),
        scorers: buildScorers(id),
        scatter: buildScatter(id),
      },
    ]),
  ) as Record<PlaceholderLeagueId, DummyLeagueData>;

/** Placeholder data for a league, or null when it has real coverage (PL). */
export function dummyLeague(id: LeagueId): DummyLeagueData | null {
  return id === "premier-league" ? null : DUMMY_LEAGUES[id];
}
