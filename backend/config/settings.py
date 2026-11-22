"""
Lens Data Platform — Centralized Configuration
================================================
All constants, URLs, and tunable parameters live here.
Scrapers/resolver/enrichment import from this single source.
"""

import os
from dotenv import load_dotenv

load_dotenv()


def _env_bool(name: str, default: bool) -> bool:
    """
    Read a boolean from an environment variable.
    Truthy values: 'true', '1', 'yes', 'on' (case-insensitive).
    Anything else (or missing) → `default`.
    """
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in ("true", "1", "yes", "on")

# ─── Supabase ────────────────────────────────────────────
SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY")

# ─── Transfermarkt ───────────────────────────────────────
TM_BASE_URL = "https://www.transfermarkt.com"
TM_PREMIER_LEAGUE_URL = f"{TM_BASE_URL}/premier-league/startseite/wettbewerb/GB1"
TM_PAGE_DELAY = 2          # Seconds between page loads
TM_HEADLESS = False        # False = watch the browser, True = production

# ─── World Cup 2026 (wc_ pipeline — isolated from EPL/UCL) ─
# Canonical TM identity source for the WC flow. National-team squad pages
# use the SAME url pattern as clubs (/{slug}/startseite/verein/{id}), so the
# EPL squad/profile parsers port over. The competition hub (pokalwettbewerb
# FIWC) renders the 12 group tables we harvest the 48 verein_ids from.
WC_HUB_URL = f"{TM_BASE_URL}/world-cup/startseite/pokalwettbewerb/FIWC"
WC_TM_SEASON = "2025"      # saison_id for 2025/26 squad pages (WC is summer 2026)

# ─── WhoScored ──────────────────────────────────────────
WS_BASE_URL = "https://www.whoscored.com"
WS_PREMIER_LEAGUE_URL = f"{WS_BASE_URL}/Regions/252/Tournaments/2/England-Premier-League"
WS_PAGE_DELAY_MIN = 3         # Min seconds between page loads (randomized)
WS_PAGE_DELAY_MAX = 5         # Max seconds between page loads (randomized)
WS_HEADLESS = False            # Must be False — manual captcha solve required
WS_MAX_RETRIES = 3            # Retry attempts per page before giving up

# ─── Fantasy Premier League ──────────────────────
# The official FPL JSON API. No key, no auth and no browser for everything we
# need: bootstrap-static/ alone carries every player with price, ownership,
# injury status and the news text, and answers in under two seconds.
#
# Read from env rather than hardcoded, which matters more here than for the
# other providers -- it is a single undocumented origin with no fallback, so
# being able to point at a mirror or proxy without a code change is worth the
# indirection.
# `or`, not os.environ.get's default argument. CI sets an undefined repo
# variable to the EMPTY STRING rather than leaving it unset, so the key is
# present and the default never fires -- the base URL silently became "/" and
# the job died on "unknown url type: '/bootstrap-static/'". Caught on a real
# runner before merge; it would have broken the first scheduled run.
FPL_BASE_URL = (
    os.environ.get("FPL_BASE_URL") or "https://fantasy.premierleague.com/api/"
).rstrip("/") + "/"

# ─── Understat ─────────────────────────────────────────
US_BASE_URL = "https://understat.com"
US_LEAGUE = "EPL"
US_SEASON = "2025"                    # Starting year of 2025/26 season
US_LEAGUE_URL = f"{US_BASE_URL}/league/{US_LEAGUE}/{US_SEASON}"
US_DELAY_MIN = 5                      # Min seconds between match page loads
US_DELAY_MAX = 9                      # Max seconds between match page loads
US_HEADLESS = _env_bool("US_HEADLESS", False)   # Env-override for CI; default False for local dev
US_RESTART_EVERY = 40                 # Restart browser every N matches
US_BLOCK_THRESHOLD = 3                # Consecutive timeouts before pause
US_BLOCK_PAUSE = 5 * 60              # Seconds to pause when rate limited
US_BATCH_SIZE = 500                   # Shots per upsert batch

# ─── Competition registry ────────────────────────────────
# Single source of truth for "which competitions do we scrape, and what is
# each provider's id for them". Replaces the singular *_PREMIER_LEAGUE_URL /
# US_LEAGUE constants above, which only ever described one league.
#
# Keys MUST match public.competitions.code in Supabase (migration 0044) —
# raw_understat_player_profiles and raw_whoscored_player_profiles now
# foreign-key on that code, so a typo here fails the insert loudly instead
# of silently creating a phantom league partition.
#
# Adding a competition should be: a row here + a row in public.competitions
# + a pipeline run for that code. No new scraper code.
#
# Verification status:
#   whoscored   — all six confirmed by hand (each URL loads its correct
#                 competition). A redirect to a /Seasons/<id>/ variant is
#                 normal; the Regions/Tournaments ids are what matter.
#   transfermarkt / understat — EPL is battle-tested (it's the league we've
#                 actually scraped). The rest follow each provider's
#                 documented URL pattern but are UNVERIFIED — if a scrape
#                 fails on a new league, suspect these first.
#
# Understat note: it covers domestic top-5 leagues only — there is no
# Champions League feed, hence understat=None for UCL. UCL xG must come
# from BSD instead.
#
# bsd: BSD's league id, used by the Understat shots fallback
# (scrapers/bsd_league.py). EPL = 1 and LALIGA = 3 were confirmed by the
# Phase 0 checks on 19 Nov 2026; None means that league has no fallback.
DEFAULT_SEASON_START_YEAR = 2026        # 2026/27

COMPETITIONS = {
    "EPL": {
        "name": "Premier League",
        "country": "England",
        "transfermarkt": {"slug": "premier-league", "id": "GB1"},
        "whoscored": {"region_id": 252, "tournament_id": 2,
                      "slug": "England-Premier-League"},
        "understat": "EPL",
        "soccerdata": "ENG-Premier League",
        "bsd": 1,
    },
    "LALIGA": {
        "name": "La Liga",
        "country": "Spain",
        "transfermarkt": {"slug": "laliga", "id": "ES1"},
        "whoscored": {"region_id": 206, "tournament_id": 4,
                      "slug": "Spain-LaLiga"},
        "understat": "La_liga",
        "soccerdata": "ESP-La Liga",
        "bsd": 3,
    },
    "BUNDESLIGA": {
        "name": "Bundesliga",
        "country": "Germany",
        "transfermarkt": {"slug": "bundesliga", "id": "L1"},
        "whoscored": {"region_id": 81, "tournament_id": 3,
                      "slug": "Germany-Bundesliga"},
        "understat": "Bundesliga",
        "soccerdata": "GER-Bundesliga",
        "bsd": None,
    },
    "SERIEA": {
        "name": "Serie A",
        "country": "Italy",
        "transfermarkt": {"slug": "serie-a", "id": "IT1"},
        "whoscored": {"region_id": 108, "tournament_id": 5,
                      "slug": "Italy-Serie-A"},
        "understat": "Serie_A",
        "soccerdata": "ITA-Serie A",
        "bsd": None,
    },
    "LIGUE1": {
        "name": "Ligue 1",
        "country": "France",
        "transfermarkt": {"slug": "ligue-1", "id": "FR1"},
        "whoscored": {"region_id": 74, "tournament_id": 22,
                      "slug": "France-Ligue-1"},
        "understat": "Ligue_1",
        "soccerdata": "FRA-Ligue 1",
        "bsd": None,
    },
    "UCL": {
        "name": "Champions League",
        # None on purpose: UCL clubs span many countries, so country has to
        # come per-club, not from the competition.
        "country": None,
        # Continental cups use /pokalwettbewerb/ rather than /wettbewerb/,
        # same as the World Cup hub above.
        "transfermarkt": {"slug": "uefa-champions-league", "id": "CL", "cup": True},
        "whoscored": {"region_id": 250, "tournament_id": 12,
                      "slug": "Europe-Champions-League"},
        "understat": None,
        "soccerdata": None,
        "bsd": 7,
    },
}


def competition(code: str) -> dict:
    """Registry entry for a competition code, or a clear error listing the
    valid codes (beats a bare KeyError deep inside a scraper run)."""
    try:
        return COMPETITIONS[code]
    except KeyError:
        raise ValueError(
            f"Unknown competition code {code!r}. "
            f"Valid codes: {', '.join(sorted(COMPETITIONS))}"
        ) from None


def tm_competition_url(code: str, season_start_year: int | None = None) -> str:
    """Competition page URL. Without an explicit season Transfermarkt serves
    the CURRENT season's club list, which silently gives you the wrong clubs
    when scraping a past season — so the season is always pinned."""
    c = competition(code)["transfermarkt"]
    kind = "pokalwettbewerb" if c.get("cup") else "wettbewerb"
    year = season_start_year or DEFAULT_SEASON_START_YEAR
    return f"{TM_BASE_URL}/{c['slug']}/startseite/{kind}/{c['id']}/plus/?saison_id={year}"


def ws_competition_url(code: str) -> str:
    w = competition(code)["whoscored"]
    return (f"{WS_BASE_URL}/Regions/{w['region_id']}"
            f"/Tournaments/{w['tournament_id']}/{w['slug']}")


def ws_tournament_url(code: str) -> str:
    """Slug-less form. WhoScored's JS config (used to auto-detect stageId)
    is served from this shorter path."""
    w = competition(code)["whoscored"]
    return f"{WS_BASE_URL}/Regions/{w['region_id']}/Tournaments/{w['tournament_id']}/"


def competition_for_soccerdata(sd_league: str) -> str:
    """Reverse lookup: soccerdata league key -> our competition code.

    whoscored_events.py builds its soccerdata reader at module level from a
    module constant, so rather than half-parameterise it (and risk tagging
    rows with a competition the reader isn't actually reading), the event
    tag is DERIVED from whatever that constant is set to. Self-consistent by
    construction.
    """
    for code, cfg in COMPETITIONS.items():
        if cfg.get("soccerdata") == sd_league:
            return code
    raise ValueError(
        f"No competition registered for soccerdata league {sd_league!r}. "
        f"Known: {[c.get('soccerdata') for c in COMPETITIONS.values() if c.get('soccerdata')]}"
    )


def us_league_url(code: str, season_start_year: int | None = None) -> str:
    league = competition(code)["understat"]
    if league is None:
        raise ValueError(
            f"{code} has no Understat coverage — use BSD for its xG data."
        )
    return f"{US_BASE_URL}/league/{league}/{season_start_year or DEFAULT_SEASON_START_YEAR}"


def bsd_league_id(code: str) -> int:
    league_id = competition(code).get("bsd")
    if league_id is None:
        raise ValueError(f"{code} has no BSD league id, so it has no shots fallback.")
    return league_id

# ─── TheSportsDB ─────────────────────────────────────────
# The "003797" fallback is a liability and is deliberately left in place for
# now: it is an old premium key that has circulated publicly for years, so a
# misspelt env var or an unset GitHub secret keeps working on a key we neither
# own nor can renew, and the day it dies this looks like a TheSportsDB outage
# rather than our misconfiguration. Removing it is a SEPARATE change, because
# four workflows pass TSDB_API_KEY as an optional secret and the WC enrichment
# reads the same settings — dropping the default before that secret is
# actually set converts a silent-but-working state into broken pipelines.
# Set the repo secret first, then delete the default.
TSDB_API_KEY = os.environ.get("TSDB_API_KEY", "003797")
TSDB_API_BASE = f"https://www.thesportsdb.com/api/v1/json/{TSDB_API_KEY}"

# Seconds between API calls — sized to the plan, not to caution. The free key
# tolerates roughly one call a second; the Single Developer plan allows 100 a
# minute, i.e. 0.6s, and 0.7 keeps a margin under that ceiling.
#
# This is the entire practical benefit of the subscription for enrichment. The
# matcher is unchanged and match QUALITY does not improve — it just stops
# waiting. Across ~1,300 players at ~2 calls each, a full `--refresh` drops
# from roughly 65 minutes to 30.
#
# It is shared with the WC and UCL enrichment scripts, which is fine: the rate
# limit is per key, not per script, and only one of them runs at a time.
TSDB_REQUEST_DELAY = 0.7

# ─── BSD ─────────────────────────────────────────────────
# Two separate uses share this client config:
#   - The UCL 2025/26 archive (raw_bsd_* tables, scrapers/bsd.py, the UCL
#     frontend route), isolated so it can be dropped after the season.
#   - The league shots fallback for when Understat is down
#     (raw_bsd_league_* tables, scrapers/bsd_league.py). This one stays.
#     See docs/BSD_SHOTS_FALLBACK_PLAN.md.
BSD_API_TOKEN     = os.environ.get("BSD_API_TOKEN")
BSD_BASE_URL      = "https://sports.bzzoiro.com/api/v2"
BSD_REQUEST_DELAY = 1.0    # Seconds between API calls (be polite — IP allowlisted)
BSD_BATCH_SIZE    = 200    # Rows per Supabase upsert call
BSD_UCL_LEAGUE_ID = 7      # Confirmed via /events/202968/ (PSG vs Bayern SF leg 1)
# Off switch for the shots fallback (daily step 8). With it off the pipeline
# behaves exactly as before: an Understat outage leaves matches without shots.
BSD_FALLBACK_ENABLED = _env_bool("BSD_FALLBACK_ENABLED", True)

# ─── Fantasy Premier League (backend/fantasy) ────────────
# The host is the ONE FPL constant that lives in .env rather than here, so it
# can be pointed at a mirror or a proxy per environment without a code change.
# It must be the API ROOT — including any /api suffix — because
# fantasy/api/endpoints.py only ever appends path segments to it.
#
# Left as None when unset rather than defaulted: a silent fallback host would
# turn a missing env var into confusing 404s deep in a service, whereas
# fantasy/api/client.py raises once, at the first call, naming the variable.
PL_BASE_URL         = os.environ.get("PL_BASE_URL")
PL_REQUEST_DELAY    = 1.0   # Seconds between calls — the API is unauthenticated, so be polite
PL_REQUEST_TIMEOUT  = 30    # Seconds; FPL responds in well under a second, a hang means trouble
PL_MAX_RETRIES      = 4     # Attempts per request before giving up

# ─── Resolver ────────────────────────────────────────────
FUZZY_MATCH_THRESHOLD = 0.85   # rapidfuzz score cutoff

# ─── Browser User Agent ─────────────────────────────────
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/120.0.0.0 Safari/537.36"
)
