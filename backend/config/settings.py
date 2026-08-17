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
DEFAULT_SEASON_START_YEAR = 2026        # 2026/27

COMPETITIONS = {
    "EPL": {
        "name": "Premier League",
        "country": "England",
        "transfermarkt": {"slug": "premier-league", "id": "GB1"},
        "whoscored": "Regions/252/Tournaments/2/England-Premier-League",
        "understat": "EPL",
    },
    "LALIGA": {
        "name": "La Liga",
        "country": "Spain",
        "transfermarkt": {"slug": "laliga", "id": "ES1"},
        "whoscored": "Regions/206/Tournaments/4/Spain-LaLiga",
        "understat": "La_liga",
    },
    "BUNDESLIGA": {
        "name": "Bundesliga",
        "country": "Germany",
        "transfermarkt": {"slug": "bundesliga", "id": "L1"},
        "whoscored": "Regions/81/Tournaments/3/Germany-Bundesliga",
        "understat": "Bundesliga",
    },
    "SERIEA": {
        "name": "Serie A",
        "country": "Italy",
        "transfermarkt": {"slug": "serie-a", "id": "IT1"},
        "whoscored": "Regions/108/Tournaments/5/Italy-Serie-A",
        "understat": "Serie_A",
    },
    "LIGUE1": {
        "name": "Ligue 1",
        "country": "France",
        "transfermarkt": {"slug": "ligue-1", "id": "FR1"},
        "whoscored": "Regions/74/Tournaments/22/France-Ligue-1",
        "understat": "Ligue_1",
    },
    "UCL": {
        "name": "Champions League",
        # None on purpose: UCL clubs span many countries, so country has to
        # come per-club, not from the competition.
        "country": None,
        # Continental cups use /pokalwettbewerb/ rather than /wettbewerb/,
        # same as the World Cup hub above.
        "transfermarkt": {"slug": "uefa-champions-league", "id": "CL", "cup": True},
        "whoscored": "Regions/250/Tournaments/12/Europe-Champions-League",
        "understat": None,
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
    return f"{WS_BASE_URL}/{competition(code)['whoscored']}"


def us_league_url(code: str, season_start_year: int | None = None) -> str:
    league = competition(code)["understat"]
    if league is None:
        raise ValueError(
            f"{code} has no Understat coverage — use BSD for its xG data."
        )
    return f"{US_BASE_URL}/league/{league}/{season_start_year or DEFAULT_SEASON_START_YEAR}"

# ─── TheSportsDB ─────────────────────────────────────────
TSDB_API_KEY = os.environ.get("TSDB_API_KEY", "003797")
TSDB_API_BASE = f"https://www.thesportsdb.com/api/v1/json/{TSDB_API_KEY}"
TSDB_REQUEST_DELAY = 1.5   # Seconds between API calls (rate limit)

# ─── BSD (UCL 2025/26 — archival, drops at season end) ───
# REST API used only for the four-club Champions League knockout coverage.
# Every BSD-related artefact (raw_bsd_* tables, this config block, the
# scraper, the enrichment script, the frontend route) is deliberately
# isolated so DROPping it after the final leaves the PL pipeline untouched.
BSD_API_TOKEN     = os.environ.get("BSD_API_TOKEN")
BSD_BASE_URL      = "https://sports.bzzoiro.com/api/v2"
BSD_REQUEST_DELAY = 1.0    # Seconds between API calls (be polite — IP allowlisted)
BSD_BATCH_SIZE    = 200    # Rows per Supabase upsert call
BSD_UCL_LEAGUE_ID = 7      # Confirmed via /events/202968/ (PSG vs Bayern SF leg 1)

# ─── Resolver ────────────────────────────────────────────
FUZZY_MATCH_THRESHOLD = 0.85   # rapidfuzz score cutoff

# ─── Browser User Agent ─────────────────────────────────
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/120.0.0.0 Safari/537.36"
)
