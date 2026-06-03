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
