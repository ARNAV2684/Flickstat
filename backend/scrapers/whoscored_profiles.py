"""
Lens Data Platform — Script 2a: WhoScored Player Profiles Scraper
==================================================================
Target:  Premier League player profiles
Output:  raw_whoscored_player_profiles table ONLY

Method:
  Phase 1 — seleniumbase UC mode → scrape 20 EPL team squad pages → collect player IDs
  Phase 2 — seleniumbase UC mode → scrape each player profile page

Why not Playwright:
  WhoScored is behind Cloudflare. seleniumbase with undetected-chromedriver
  bypasses it. Playwright gets blocked immediately.

Usage:
    python -m scrapers.whoscored_profiles

Notes:
  - Bio data lives in span.info-label siblings in the DOM
  - DOB is inside <i> tag: "26 years old (<i>11-06-1999</i>)"
  - require.config.params['args'] keys: currentTeamId, playerId, tournaments
  - tournaments[] contains per-tournament stats (Rating, Goals, Assists, etc.)
  - Strengths/weaknesses/style_of_play are NOT available on the profile page
"""

import argparse
import json
import re
import time
import random
from datetime import datetime, timezone

from seleniumbase import Driver

from config.settings import DEFAULT_SEASON_START_YEAR, competition
from db.client import supabase

from utils.logger import get_logger

logger = get_logger("scrapers.whoscored")

# ─── CONFIG ─────────────────────────────────────────────────────────────────

WS_BASE_URL     = "https://www.whoscored.com"
WS_PLAYER_URL   = "https://www.whoscored.com/Players/{player_id}/Show/"
WS_TEAM_URL     = "https://www.whoscored.com/Teams/{team_id}/Show/"

# Delay ranges (seconds) — be polite, WhoScored bans fast scrapers
DELAY_BETWEEN_PLAYERS = (4, 7)
DELAY_BETWEEN_TEAMS   = (6, 10)

# How many players to scrape before a longer cooldown
BATCH_SIZE    = 20
BATCH_COOLDOWN = 30  # seconds

HEADLESS = False  # UC mode works better headless=False; set True only if stable


# ─── TEAM LISTS, PER COMPETITION-SEASON ─────────────────────────────────────
#
# Hardcoded rather than discovered at runtime, unlike the Transfermarkt
# scraper's live club discovery. WhoScored sits behind Cloudflare and only
# yields its team list through the UC-mode browser, so runtime discovery
# can't be exercised in CI or verified cheaply. A competition-season with no
# entry raises rather than silently scraping the wrong league's teams — see
# teams_for().
#
# HOW THESE WERE OBTAINED AND VERIFIED (2026-08-18)
#
# Every id below was read off its competition page for the 2026/2027 season
# (confirmed via the page's own season selector), taking the team id and
# name from the SAME anchor href — the same single-element rule that fixed
# the Transfermarkt club-id defect, so an id can't drift from its name.
#
# Each id was then independently re-resolved by loading
# /Teams/<id>/Show/ and comparing the page title to the discovered name.
# That's a different code path from the league-table parse, so agreement is
# real evidence rather than the parser checking its own work.
#
# Result: 96/96 verified, zero mismatches.
#
# Cross-checks that passed:
#   - Premier League 26/27 delta vs 25/26 is exactly out Burnley(184),
#     West Ham(29), Wolves(161) / in Coventry(17), Hull(214), Ipswich(165)
#     — matching what Transfermarkt discovery found via entirely separate ids.
#   - Bundesliga and Ligue 1 return 18 clubs, not 20. Any code assuming 20
#     is wrong for two of the five leagues.
#
# TO ADD A SEASON: open the competition page, switch the season selector,
# and re-read the list. Ids are stable per club but promotion/relegation
# changes membership every year.

WS_TEAMS_BY_COMPETITION: dict[str, dict[int, list[dict]]] = {}


def _teams(*pairs: tuple[str, str]) -> list[dict]:
    return [{"team_id_ws": i, "team_name_ws": n} for i, n in pairs]


# Premier League 2025/26 — the season already scraped. Retained so the
# existing data stays reproducible.
# (The old note here claimed Sunderland was id 356; that was wrong. Verified
# against WhoScored: Sunderland is 16, as the list always had it.)
WS_TEAMS_BY_COMPETITION["EPL"] = {
    2025: _teams(
        ("13", "Arsenal"), ("24", "Aston Villa"), ("183", "Bournemouth"),
        ("189", "Brentford"), ("211", "Brighton"), ("184", "Burnley"),
        ("15", "Chelsea"), ("162", "Crystal Palace"), ("31", "Everton"),
        ("170", "Fulham"), ("19", "Leeds United"), ("26", "Liverpool"),
        ("167", "Manchester City"), ("32", "Manchester United"),
        ("23", "Newcastle"), ("174", "Nottingham Forest"), ("16", "Sunderland"),
        ("30", "Tottenham"), ("29", "West Ham"), ("161", "Wolves"),
    ),
    2026: _teams(
        ("13", "Arsenal"), ("24", "Aston Villa"), ("183", "Bournemouth"),
        ("189", "Brentford"), ("211", "Brighton"), ("15", "Chelsea"),
        ("17", "Coventry"), ("162", "Crystal Palace"), ("31", "Everton"),
        ("170", "Fulham"), ("214", "Hull"), ("165", "Ipswich"),
        ("19", "Leeds"), ("26", "Liverpool"), ("167", "Manchester City"),
        ("32", "Manchester United"), ("23", "Newcastle"),
        ("174", "Nottingham Forest"), ("16", "Sunderland"), ("30", "Tottenham"),
    ),
}

WS_TEAMS_BY_COMPETITION["LALIGA"] = {
    2026: _teams(
        ("53", "Athletic Club"), ("63", "Atletico Madrid"), ("65", "Barcelona"),
        ("62", "Celta Vigo"), ("60", "Deportivo Alaves"),
        ("59", "Deportivo de A Coruna"), ("833", "Elche"), ("70", "Espanyol"),
        ("819", "Getafe"), ("832", "Levante"), ("69", "Malaga"),
        ("131", "Osasuna"), ("56", "Racing Santander"), ("64", "Rayo Vallecano"),
        ("54", "Real Betis"), ("52", "Real Madrid"), ("68", "Real Sociedad"),
        ("67", "Sevilla"), ("55", "Valencia"), ("839", "Villarreal"),
    ),
}

# 18 clubs, not 20.
WS_TEAMS_BY_COMPETITION["BUNDESLIGA"] = {
    2026: _teams(
        ("1730", "Augsburg"), ("36", "Bayer Leverkusen"), ("37", "Bayern Munich"),
        ("44", "Borussia Dortmund"), ("134", "Borussia M.Gladbach"),
        ("45", "Eintracht Frankfurt"), ("1134", "Elversberg"), ("282", "FC Koln"),
        ("50", "Freiburg"), ("38", "Hamburger SV"), ("1211", "Hoffenheim"),
        ("219", "Mainz 05"), ("810", "Paderborn"), ("7614", "RB Leipzig"),
        ("39", "Schalke 04"), ("796", "Union Berlin"), ("41", "VfB Stuttgart"),
        ("42", "Werder Bremen"),
    ),
}

WS_TEAMS_BY_COMPETITION["SERIEA"] = {
    2026: _teams(
        ("80", "AC Milan"), ("300", "Atalanta"), ("71", "Bologna"),
        ("78", "Cagliari"), ("1290", "Como"), ("73", "Fiorentina"),
        ("2732", "Frosinone"), ("278", "Genoa"), ("75", "Inter"),
        ("87", "Juventus"), ("77", "Lazio"), ("79", "Lecce"), ("269", "Monza"),
        ("276", "Napoli"), ("24341", "Parma Calcio 1913"), ("84", "Roma"),
        ("2889", "Sassuolo"), ("72", "Torino"), ("86", "Udinese"),
        ("85", "Venezia"),
    ),
}

# 18 clubs, not 20.
WS_TEAMS_BY_COMPETITION["LIGUE1"] = {
    2026: _teams(
        ("614", "Angers"), ("308", "Auxerre"), ("2332", "Brest"),
        ("217", "Le Havre"), ("611", "Le Mans"), ("309", "Lens"),
        ("607", "Lille"), ("146", "Lorient"), ("228", "Lyon"),
        ("249", "Marseille"), ("248", "Monaco"), ("613", "Nice"),
        ("2832", "Paris FC"), ("304", "Paris Saint-Germain"), ("313", "Rennes"),
        ("148", "Strasbourg"), ("246", "Toulouse"), ("229", "Troyes"),
    ),
}


def teams_for(competition_code: str, season_start_year: int) -> list[dict]:
    """Team list for a competition-season, or a hard failure.

    Deliberately raises instead of falling back to the Premier League. The
    caller now takes --competition, so a silent fallback would scrape EPL
    squads and tag them as La Liga — the same shape of silent mistagging
    that TM-001 caused, and far more expensive to notice after the fact
    than a refusal to start.
    """
    teams = WS_TEAMS_BY_COMPETITION.get(competition_code, {}).get(season_start_year)
    if not teams:
        have = {c: sorted(s) for c, s in WS_TEAMS_BY_COMPETITION.items()}
        raise ValueError(
            f"No WhoScored team ids for {competition_code} {season_start_year}. "
            f"Available: {have}. Add them to WS_TEAMS_BY_COMPETITION — verify each "
            f"id by loading https://www.whoscored.com/Teams/<id>/Show/ and checking "
            f"the page title names the club you expect."
        )
    return teams


# ─── PHASE 1b: SCRAPE TEAM SQUAD PAGE FOR PLAYER IDs ────────────────────────

def scrape_team_squad(driver, team: dict) -> list[dict]:
    """
    Extract player IDs by calling WhoScored's internal stats API.
    First visits team page to get stageId from require.config.params['args'],
    then calls the StatisticsFeed API which returns JSON directly.
    """
    url = WS_TEAM_URL.format(team_id=team["team_id_ws"])
    logger.info(f"  Scraping squad: {team['team_name_ws']} → {url}")

    try:
        driver.get(url)
        time.sleep(random.uniform(5, 7))

        # ── Step 1: Extract stageId from the embedded JS config ──
        stage_id = None
        try:
            args = driver.execute_script(
                "return require.config.params['args'] || null;"
            )
            if args:
                stage_id = args.get("stageId")
        except Exception:
            pass

        # Fallback: regex on page source
        if not stage_id:
            match = re.search(r'stageId["\s:]+(\d+)', driver.page_source)
            if match:
                stage_id = match.group(1)

        if not stage_id:
            logger.warning(f"  Could not find stageId for {team['team_name_ws']}")
            return []

        logger.info(f"  Got stageId: {stage_id}")

        # ── Step 2: Call the StatisticsFeed API page by page ──
        players = []
        seen = set()
        page = 1

        while True:
            api_url = (
                f"https://www.whoscored.com/StatisticsFeed/1/GetPlayerStatistics"
                f"?category=summary&subcategory=all&statsAccumulationType=0"
                f"&isCurrent=true&playerId=&teamIds={team['team_id_ws']}"
                f"&matchId=&stageId={stage_id}&s=&sortBy=Rating&sortAscending="
                f"&age=&ageComparisonType=&appearances=&appearancesComparisonType="
                f"&field=Overall&nationality=&positionOptions=&timeOfTheGameEnd="
                f"&timeOfTheGameStart=&isMinApp=false&page={page}"
                f"&includeZeroValues=true&numberOfPlayersToPick=10"
            )

            driver.get(api_url)
            time.sleep(random.uniform(2, 3))

            # Response is JSON rendered as plain text in the browser
            try:
                raw = driver.find_element("css selector", "pre, body").text
                data = json.loads(raw)
            except Exception as e:
                logger.warning(f"  JSON parse failed on page {page}: {e}")
                break

            player_rows = data.get("playerTableStats", [])
            if not player_rows:
                break

            for row in player_rows:
                pid = str(row.get("playerId", "")).strip()
                name = row.get("name", "").strip()
                if pid and pid not in seen:
                    seen.add(pid)
                    players.append({
                        "player_id_ws": pid,
                        "name_ws":      name,
                        "team_name_ws": team["team_name_ws"],
                    })

            # Check if more pages
            total = data.get("paging", {}).get("totalPages", 1)
            logger.info(f"  Page {page}/{total} — {len(player_rows)} players")
            if page >= total:
                break
            page += 1
            time.sleep(random.uniform(2, 3))

        logger.info(f"  Found {len(players)} players for {team['team_name_ws']}")
        return players

    except Exception as e:
        logger.error(f"  Squad scrape failed for {team['team_name_ws']}: {e}")
        return []


# ─── PHASE 2: EXTRACT PROFILE DATA FROM PLAYER PAGE ─────────────────────────

def extract_profile_data(driver, player: dict) -> dict | None:
    """
    Visit a player's WhoScored profile page and extract:
    - full_name_ws, dob_ws, age_ws, height_ws, nationality_ws
    - positions_ws, overall_rating_ws
    - season_stats_ws (JSONB)
    - position_stats_ws (JSONB)
    - strengths_ws, weaknesses_ws, style_of_play_ws (JSONB)

    WhoScored embeds all data as a JS object. We extract it via
    execute_script() rather than DOM parsing.
    """
    url = WS_PLAYER_URL.format(player_id=player["player_id_ws"])

    try:
        _uc_get(driver, url)
        time.sleep(random.uniform(3, 5))

        # ── Sit through a challenge rather than treating it as a block ──
        if not _wait_past_cloudflare(driver, timeout=25):
            logger.warning(f"  Cloudflare block detected for player {player['player_id_ws']}")
            return None

        page_source = driver.page_source

        # ── Extract bio fields from DOM ──
        bio = _extract_bio(driver)

        # ── Extract stats/strengths from embedded JS object ──
        js_data = _extract_js_data(driver, page_source)

        

        rating       = js_data.get("overallRating")
        season_stats = js_data.get("season_stats", [])

        return {
            "player_id_ws":      player["player_id_ws"],
            "name_ws":           player["name_ws"],
            "full_name_ws":      bio.get("full_name"),
            "team_name_ws":      player.get("team_name_ws"),
            "shirt_number_ws":   bio.get("shirt_number"),
            "dob_ws":            bio.get("dob"),
            "age_ws":            bio.get("age"),
            "height_ws":         bio.get("height"),
            "nationality_ws":    bio.get("nationality"),
            "positions_ws":      bio.get("positions"),
            "season_stats_ws":   json.dumps(season_stats)   if season_stats   else None,
            "position_stats_ws": None,   # not available on profile page
            "strengths_ws":      None,   # not available on profile page
            "weaknesses_ws":     None,   # not available on profile page
            "style_of_play_ws":  None,   # not available on profile page
            "overall_rating_ws": rating,
            # Written only here, on the success path. A Cloudflare block or an
            # exception returns before this, leaving the column null so the
            # resume check retries the player. See migration 0111.
            "bio_attempted_at":  datetime.now(timezone.utc).isoformat(),
        }

    except Exception as e:
        logger.warning(f"  Profile extraction failed for {player.get('name_ws')} "
                       f"(ID: {player['player_id_ws']}): {e}")
        return None


class BrowserGone(RuntimeError):
    """The browser process died — every later request is guaranteed to fail."""


def _browser_alive(driver) -> bool:
    """
    Whether the WebDriver session still answers.

    A dead browser and a bad profile page look identical to the caller:
    extract_profile_data() returns None for both. That cost a full hour on
    2026-08-24, when Chrome died at player 120 of 279 and the loop dutifully
    "failed" the remaining 159 at ~21s each, then "retried" them against the
    same corpse.

    The probe costs one round-trip and only runs after a failure, so the
    happy path is untouched.
    """
    try:
        _ = driver.title
        return True
    except Exception:
        return False


def _uc_get(driver, url: str, reconnect: float = 4.0) -> None:
    """Load a page the way UC mode intends, not with a plain driver.get().

    driver.get() drives the page with the webdriver attached the whole time,
    which is precisely what Cloudflare fingerprints. uc_open_with_reconnect()
    DISCONNECTS the driver, lets the browser load and clear the challenge on
    its own, then reattaches — that is the entire reason UC mode exists, and
    this scraper was not using it.

    Falls back to driver.get() if the method is missing, so an older
    seleniumbase still runs rather than crashing on an attribute error.
    """
    opener = getattr(driver, "uc_open_with_reconnect", None)
    if opener:
        opener(url, reconnect)
    else:
        driver.get(url)


def _try_solve_cf(driver) -> bool:
    """Click the Cloudflare Turnstile checkbox, if one is sitting there.

    A challenge that never resolves on its own is usually waiting for a
    click. uc_gui_click_cf() drives a real mouse via the OS rather than the
    webdriver, which is why it works where a scripted .click() does not — and
    why HEADLESS must stay False.

    Best effort: returns False rather than raising when the helper is absent
    or there is nothing to click, because a failed solve attempt should not
    end a run that might still recover.
    """
    for name in ("uc_gui_click_cf", "uc_gui_handle_cf", "uc_gui_click_captcha"):
        fn = getattr(driver, name, None)
        if not fn:
            continue
        try:
            fn()
            logger.info(f"  Attempted Cloudflare solve via {name}()")
            time.sleep(4)
            return True
        except Exception as e:
            logger.debug(f"  {name}() failed: {e}")
    return False


def _wait_past_cloudflare(driver, timeout: int = 45, poll: float = 2.0) -> bool:
    """Wait for a Cloudflare interstitial to clear. True if we got through.

    Cloudflare's "Just a moment..." page is TRANSIENT — it runs a JS check and
    then forwards you. UC mode is built to sit through exactly that. The old
    code slept 3-5 seconds, called _is_blocked() once, and treated a
    still-running challenge as a permanent block, which is how a scrape that
    was about to succeed reported failure.

    Polling instead means a slow challenge costs seconds rather than the whole
    run. The browser is visible (HEADLESS=False) so a human can also click a
    checkbox if Cloudflare escalates to an interactive one — impossible when
    the script gave up before the widget finished rendering.

    Returns False only if the challenge is STILL up when the window expires,
    which is a real block worth reporting.
    """
    waited = 0.0
    while waited < timeout:
        if not _is_blocked(driver):
            if waited:
                logger.info(f"  Cloudflare cleared after {waited:.0f}s")
            return True
        if waited and waited % 10 < poll:
            logger.info(
                f"  Cloudflare challenge still up after {waited:.0f}s "
                f"(window is visible — solve it by hand if prompted)"
            )
        time.sleep(poll)
        waited += poll
    return False


def _is_blocked(driver) -> bool:
    """Check if we are actually sitting on a Cloudflare interstitial.

    The previous version returned:

        "cloudflare" in source and "challenge" in source

    which is TRUE ON EVERY HEALTHY WHOSCORED PAGE. Cloudflare injects
    /cdn-cgi/challenge-platform/ telemetry scripts into normal, un-challenged
    responses, so both substrings are present when nothing is wrong. The
    scraper therefore reported "Cloudflare block" against a fully rendered
    page showing live scores — and no amount of waiting, driver matching or
    VPN toggling could fix a page that was never blocked.

    Detection is now positive evidence only: the interstitial's own title, or
    the DOM nodes Cloudflare renders while a challenge is actually running.
    Substring sniffing of page_source is not used at all, because the markers
    it would look for are present either way.
    """
    title = (driver.title or "").lower()
    if "just a moment" in title or "attention required" in title:
        return True

    # These exist only while a challenge is on screen. The script tags do
    # not — which was the whole problem.
    try:
        found = driver.find_elements(
            "css selector",
            "#challenge-running, #challenge-form, #cf-challenge-running, "
            ".cf-browser-verification, #turnstile-wrapper",
        )
        return len(found) > 0
    except Exception:
        return False


# Consent wall. Not Cloudflare, but it covers the page and must go before
# any DOM reading — a squad page behind this modal parses as empty.
_CONSENT_SELECTORS = (
    "button[mode='primary']",
    "button.message-button",
    "//button[contains(., 'Accept all')]",
    "//button[contains(., 'Accept All')]",
    "//button[contains(., 'AGREE')]",
)


def _dismiss_consent(driver) -> bool:
    """Dismiss WhoScored's 'We value your privacy' modal if present."""
    for sel in _CONSENT_SELECTORS:
        try:
            if sel.startswith("//"):
                els = driver.find_elements("xpath", sel)
            else:
                els = driver.find_elements("css selector", sel)
            for el in els:
                if el.is_displayed():
                    el.click()
                    logger.info(f"  Dismissed consent modal via {sel!r}")
                    time.sleep(2)
                    return True
        except Exception:
            continue
    return False


def _extract_bio(driver) -> dict:
    """
    Extract bio fields using span.info-label siblings.
 
    Page structure:
      <span class="info-label">Age: </span>26 years old (<i>11-06-1999</i>)
      <span class="info-label">Height: </span>193cm
      <span class="info-label">Nationality: </span>
        <span class="iconize iconize-icon-left">Germany ...</span>
      <span class="info-label">Positions: </span>
        <span><span style="display:inline-block;">Midfielder,</span>...</span>
      <span class="info-label">Shirt Number: </span>29
      <span class="info-label">Current Team: </span>Arsenal
    """
    bio = {}
 
    try:
        labels = driver.find_elements("css selector", "span.info-label")
 
        for label in labels:
            label_text = label.text.strip().lower().rstrip(":")
 
            try:
                # Get the parent div of this label, then extract sibling text
                parent = label.find_element("xpath", "..")
                # Full text of parent div minus the label text itself
                full_text = parent.text.strip()
                # Remove the label portion from the front
                value = full_text[len(label.text):].strip()
 
                if "age" in label_text:
                    # value: "26 years old (11-06-1999)"
                    # DOB is inside <i> tag — extract via inner_html
                    try:
                        i_el = parent.find_element("css selector", "i")
                        dob_raw = i_el.text.strip()  # "11-06-1999"
                        # Parse DD-MM-YYYY → YYYY-MM-DD
                        parts = dob_raw.split("-")
                        if len(parts) == 3:
                            bio["dob"] = f"{parts[2]}-{parts[1]}-{parts[0]}"
                    except Exception:
                        pass
                    # Extract age number
                    age_match = re.search(r"(\d+)\s+years", value)
                    if age_match:
                        bio["age"] = int(age_match.group(1))
 
                elif "height" in label_text:
                    # value: "193cm"
                    bio["height"] = value if value else None
 
                elif "nationality" in label_text:
                    # value comes from iconize span — get just the text before the flag icon
                    try:
                        nat_span = parent.find_element(
                            "css selector", "span.iconize"
                        )
                        # text includes "Germany" + icon text (usually empty)
                        nat_text = nat_span.text.strip()
                        bio["nationality"] = nat_text if nat_text else None
                    except Exception:
                        bio["nationality"] = value if value else None
 
                elif "position" in label_text:
                    # Collect all inline-block spans
                    try:
                        pos_spans = parent.find_elements(
                            "css selector",
                            "span[style*='inline-block']"
                        )
                        if pos_spans:
                            pos_parts = [
                                s.text.strip().rstrip(",")
                                for s in pos_spans
                                if s.text.strip()
                            ]
                            bio["positions"] = ", ".join(pos_parts)
                        else:
                            bio["positions"] = value if value else None
                    except Exception:
                        bio["positions"] = value if value else None
 
                elif "shirt" in label_text or "number" in label_text:
                    try:
                        bio["shirt_number"] = int(value)
                    except Exception:
                        bio["shirt_number"] = None
 
                elif "name" in label_text and "current" not in label_text:
                    bio["full_name"] = value if value else None
 
            except Exception:
                continue
 
    except Exception as e:
        logger.debug(f"Bio extraction error: {e}")
 
    return bio


def _extract_js_data(driver, page_source: str) -> dict:
    """
    Extract stats and rating from require.config.params['args'].tournaments[].
 
    Structure confirmed from debug:
    {
      "currentTeamId": 13,
      "playerId": 326413,
      "tournaments": [
        {
          "TournamentName": "Premier League",
          "SeasonId": 10743,
          "Rating": 6.58,
          "Goals": 0,
          "Assists": 1,
          "GameStarted": 3,
          "TotalPasses": 66,
          "AccuratePasses": 42,
          "KeyPasses": 4,
          "TotalShots": 5,
          "ShotsOnTarget": 1,
          "TotalTackles": 3,
          "AerialWon": 9,
          "AerialLost": 13,
          "Dribbles": 3,
          "Yellow": 0,
          "Red": 0,
          "PositionText": null,   ← often null, use bio instead
          "PlayedPositionsRaw": null,
          ... etc
        },
        { second tournament entry... }
      ]
    }
 
    NOTE: DOB, FirstName, LastName, Height are null in JS object.
          Strengths/weaknesses/style_of_play do NOT exist on this page.
          These columns will remain NULL — that is acceptable raw data.
    """
    try:
        args = driver.execute_script(
            "return require.config.params['args'] || null;"
        )
        if args and isinstance(args, dict):
            return _parse_js_player_object(args)
    except Exception:
        pass
 
    # Fallback: regex on page source
    match = re.search(
        r"require\.config\.params\[.args.\]\s*=\s*(\{.*?\});\s*\n",
        page_source,
        re.DOTALL
    )
    if match:
        try:
            data = json.loads(match.group(1))
            return _parse_js_player_object(data)
        except Exception:
            pass
 
    logger.debug("JS data extraction: no pattern matched")
    return {}


def _parse_js_player_object(data: dict) -> dict:
    """
    Parse require.config.params['args'] into our schema fields.
 
    tournaments[] → season_stats_ws (one entry per competition)
    Rating        → overall_rating_ws (average across all tournaments,
                    or the primary league entry)
    """
    result = {
        "overallRating": None,
        "season_stats":  [],
        "strengths":     [],   # not available on WhoScored profile page
        "weaknesses":    [],   # not available on WhoScored profile page
        "styleOfPlay":   [],   # not available on WhoScored profile page
    }
 
    tournaments = data.get("tournaments", [])
    if not tournaments:
        return result
 
    season_stats = []
    ratings = []
 
    for t in tournaments:
        if not isinstance(t, dict):
            continue
 
        rating = t.get("Rating")
        if rating and float(rating) > 0:
            ratings.append(float(rating))
 
        apps_started = t.get("GameStarted", 0) or 0
        apps_sub     = t.get("SubOn", 0) or 0
        apps_total   = apps_started + apps_sub
 
        stat = {
            "tournament":    t.get("TournamentName"),
            "season_id":     t.get("SeasonId"),
            "apps":          f"{apps_started}({apps_sub})" if apps_sub else str(apps_started),
            "mins":          None,  # not in this endpoint
            "goals":         t.get("Goals"),
            "assists":       t.get("Assists"),
            "yc":            t.get("Yellow"),
            "rc":            t.get("Red"),
            "spg":           round(t.get("TotalShots", 0) / apps_total, 2)
                             if apps_total else None,
            "key_passes":    t.get("KeyPasses"),
            "total_passes":  t.get("TotalPasses"),
            "accurate_passes": t.get("AccuratePasses"),
            "total_tackles": t.get("TotalTackles"),
            "aerial_won":    t.get("AerialWon"),
            "aerial_lost":   t.get("AerialLost"),
            "dribbles":      t.get("Dribbles"),
            "rating":        rating,
        }
        season_stats.append(stat)
 
    result["season_stats"] = season_stats
 
    # Overall rating = rating from primary tournament (first entry, usually the league)
    # Fallback to average across all tournaments
    if season_stats and season_stats[0].get("rating"):
        result["overallRating"] = season_stats[0]["rating"]
    elif ratings:
        result["overallRating"] = round(sum(ratings) / len(ratings), 3)
 
    return result


# ─── PHASE 3: STORE IN SUPABASE ─────────────────────────────────────────────

def store_profiles(profiles: list[dict], competition_code: str,
                    season_start_year: int) -> int:
    """Upsert a batch of player profiles into raw_whoscored_player_profiles.

    These rows hold SEASON-AGGREGATED stats, so since migration 0046 they
    are keyed (player, season, competition) — previously player_id_ws
    alone, which meant a new season's scrape overwrote the previous one.
    Both columns are NOT NULL, so omitting them fails the insert loudly
    instead of silently mistagging the data.
    """
    if not profiles:
        return 0

    rows = []
    for p in profiles:
        rows.append({
            "player_id_ws":      p["player_id_ws"],
            "competition_code":  competition_code,
            "season_start_year": season_start_year,
            "name_ws":           p.get("name_ws"),
            "full_name_ws":      p.get("full_name_ws"),
            "team_name_ws":      p.get("team_name_ws"),
            "shirt_number_ws":   p.get("shirt_number_ws"),
            "dob_ws":            p.get("dob_ws"),
            "age_ws":            p.get("age_ws"),
            "height_ws":         p.get("height_ws"),
            "nationality_ws":    p.get("nationality_ws"),
            "positions_ws":      p.get("positions_ws"),
            "season_stats_ws":   p.get("season_stats_ws"),
            "position_stats_ws": p.get("position_stats_ws"),
            "strengths_ws":      p.get("strengths_ws"),
            "weaknesses_ws":     p.get("weaknesses_ws"),
            "style_of_play_ws":  p.get("style_of_play_ws"),
            "overall_rating_ws": p.get("overall_rating_ws"),
            # Set by _scrape_player_profile ONLY on its success path, so a
            # blocked or failed visit leaves it null and the player is retried.
            # This row builder is an explicit whitelist: a field added to the
            # scrape output but not listed here is silently dropped on the way
            # to the database, which is exactly what happened the first time
            # this column was added.
            "bio_attempted_at":  p.get("bio_attempted_at"),
        })

    supabase.table("raw_whoscored_player_profiles").upsert(
        rows, on_conflict="player_id_ws,season_start_year,competition_code"
    ).execute()

    return len(rows)


# ─── HELPERS ─────────────────────────────────────────────────────────────────

def _safe_int(val) -> int | None:
    try:
        return int(str(val).strip().replace(",", ""))
    except Exception:
        return None


def _safe_float(val) -> float | None:
    try:
        return float(str(val).strip().replace(",", ""))
    except Exception:
        return None


def _get_already_scraped(competition_code: str, season_start_year: int) -> set:
    """player_id_ws SUCCESSFULLY scraped for this competition-season.

    Must be scoped: profiles are keyed (player, season, competition), so an
    unscoped check would treat a player scraped for last season as done for
    this one and skip them, leaving the new season permanently empty for
    everyone who also played the previous one.

    "SUCCESSFULLY" is load-bearing, and used not to be. This returned every
    row that EXISTED, so a row written without bio counted as done and was
    skipped on every subsequent run. The per-player profile visit is where
    dob/height/nationality come from, and it is the part that fails: a
    Cloudflare streak aborts the run after 5 consecutive blocks, while the
    stats gathered from the team feed are still written. The result was four
    clubs where every player had a row and none had a date of birth --

        Chelsea 20/20, Fulham 17/17, Barcelona 19/19, Osasuna 18/18

    -- and a re-run that reported "already scraped: 390" and changed nothing.
    Age and height rendered as an em dash on those players' pages, with no
    error logged anywhere.

    So a row with no dob_ws counts as NOT done and is re-attempted. This is
    the same rule the World Cup scraper reached independently, where --resume
    re-attempts exactly the dob-null rows.

    A dob alone is NOT sufficient to decide, because ~100 players genuinely
    have no bio on WhoScored and would then be re-visited every night forever.
    bio_attempted_at closes that: it is stamped only when the profile page
    actually loaded and parsed, so "asked and got nothing" counts as done
    while "never managed to ask" does not. A blocked visit writes no row at
    all, so it retries. See migration 0111.
    """
    existing = set()
    offset = 0
    while True:
        res = (
            supabase.table("raw_whoscored_player_profiles")
            .select("player_id_ws, dob_ws, bio_attempted_at")
            .eq("competition_code", competition_code)
            .eq("season_start_year", season_start_year)
            .range(offset, offset + 999)
            .execute()
        )
        if not res.data:
            break
        for row in res.data:
            # Done = we have a dob, OR we already opened his profile and
            # there simply was no bio on it. Without the second clause the
            # ~100 players WhoScored genuinely holds nothing for get
            # re-visited on every single run, forever.
            if row.get("dob_ws") or row.get("bio_attempted_at"):  # type: ignore
                existing.add(str(row["player_id_ws"]))  # type: ignore
        if len(res.data) < 1000:
            break
        offset += 1000
    return existing


# ─── MAIN PIPELINE ───────────────────────────────────────────────────────────

def main(competition_code: str = "EPL",
         season_start_year: int = DEFAULT_SEASON_START_YEAR):
    comp = competition(competition_code)
    logger.info("=" * 60)
    logger.info(f"  LENS SCRAPER — WhoScored Player Profiles "
                f"({comp['name']} {season_start_year}/{str(season_start_year + 1)[-2:]})")
    logger.info("=" * 60)

    teams = teams_for(competition_code, season_start_year)
    logger.info(f"Teams to scrape: {len(teams)}")

    # ── Resume protection (scoped to this competition-season) ──
    already_done = _get_already_scraped(competition_code, season_start_year)
    logger.info(f"Already scraped: {len(already_done)} players")

    # ── Launch UC browser ──
    logger.info("Launching UC browser...")
    driver = Driver(uc=True, headless=HEADLESS)
    batch_buffer = []
    try:
        # Warm up on homepage
        logger.info("Warming up on WhoScored homepage...")
        _uc_get(driver, WS_BASE_URL)
        time.sleep(random.uniform(3, 5))

        # Wait briefly, then actively click the checkbox if one is up, then
        # wait again. Waiting alone never passes a challenge that is sitting
        # there asking to be clicked.
        # Consent modal first: it is far more likely than a challenge, and
        # it blocks DOM reads just as effectively.
        _dismiss_consent(driver)

        if not _wait_past_cloudflare(driver, timeout=15):
            _try_solve_cf(driver)

        if not _wait_past_cloudflare(driver, timeout=30):
            # RAISE, don't return. Returning quietly meant the pipeline
            # printed "OK Step 2 completed" and "PIPELINE COMPLETE OK" after
            # scraping zero players — a blocked run that reports success is
            # how you end up building on data that was never fetched.
            raise RuntimeError(
                "Cloudflare blocked the WhoScored homepage and the challenge "
                "did not clear within the wait window. Try: 1) toggle WARP "
                "OFF (Cloudflare distrusts WARP egress; note Transfermarkt "
                "wants it ON) 2) confirm uc_driver matches your installed "
                "Chrome build 3) wait for the IP reputation to recover."
            )

        logger.info("Session warm ✓")

        # ── Phase 1: Scrape all 20 squad pages to collect player IDs ──
        logger.info(f"Phase 1: Scraping {len(teams)} squad pages...")
        all_players = []
        squad_sizes: dict[str, int] = {}
        for idx, team in enumerate(teams, 1):
            logger.info(f"  [{idx}/{len(teams)}] {team['team_name_ws']}")
            found = scrape_team_squad(driver, team)
            squad_sizes[team["team_name_ws"]] = len(found)
            all_players.extend(found)
            time.sleep(random.uniform(*DELAY_BETWEEN_TEAMS))

        _warn_on_empty_squads(squad_sizes)

        # Deduplicate (players on loan may appear in multiple squad pages)
        seen = set()
        unique_players = []
        for p in all_players:
            if p["player_id_ws"] not in seen:
                seen.add(p["player_id_ws"])
                unique_players.append(p)

        logger.info(f"Phase 1 complete — {len(unique_players)} unique players discovered")

        # Filter out already done
        remaining = [
            p for p in unique_players
            if str(p["player_id_ws"]) not in already_done
        ]
        logger.info(f"Remaining to scrape: {len(remaining)}")

        if not remaining:
            logger.info("All players already scraped. Nothing to do.")
            return

        # ── Phase 2: Scrape individual profile pages ──
        total_saved   = 0
        batch_buffer  = []
        failed        = []

        for idx, player in enumerate(remaining, 1):
            logger.info(
                f"[{idx}/{len(remaining)}] "
                f"{player.get('name_ws', 'Unknown')} "
                f"(ID: {player['player_id_ws']})"
            )

            profile = extract_profile_data(driver, player)

            if profile:
                batch_buffer.append(profile)
                logger.info(
                    f"  ✓ rating={profile.get('overall_rating_ws')} "
                    f"dob={profile.get('dob_ws')} "
                    f"positions={profile.get('positions_ws')}"
                )
            else:
                # Distinguish "this page didn't parse" from "there is no
                # browser any more". Only the first is worth continuing past.
                if not _browser_alive(driver):
                    raise BrowserGone(
                        f"browser session died at player {idx}/{len(remaining)} "
                        f"({player.get('name_ws')})")
                failed.append(player)
                logger.warning(f"  ✗ Failed — will retry at end")

            # Sleep between players
            sleep_time = random.uniform(*DELAY_BETWEEN_PLAYERS)
            logger.info(f"  Sleeping {sleep_time:.1f}s...")
            time.sleep(sleep_time)

            # Flush batch to DB every BATCH_SIZE players
            if len(batch_buffer) >= BATCH_SIZE:
                saved = store_profiles(batch_buffer, competition_code, season_start_year)
                total_saved += saved
                logger.info(f"  Flushed {saved} profiles to DB (total: {total_saved})")
                batch_buffer = []

                # Longer cooldown between batches
                logger.info(f"  Batch cooldown {BATCH_COOLDOWN}s...")
                time.sleep(BATCH_COOLDOWN)

        # Flush remaining
        if batch_buffer:
            saved = store_profiles(batch_buffer, competition_code, season_start_year)
            total_saved += saved
            logger.info(f"Flushed final {saved} profiles (total: {total_saved})")

        # ── Retry failed players once ──
        if failed:
            logger.info(f"\nRetrying {len(failed)} failed players...")
            time.sleep(15)

            retry_buffer = []
            for player in failed:
                logger.info(f"  Retry: {player.get('name_ws')} (ID: {player['player_id_ws']})")
                profile = extract_profile_data(driver, player)
                if profile:
                    retry_buffer.append(profile)
                elif not _browser_alive(driver):
                    raise BrowserGone("browser session died during the retry pass")
                time.sleep(random.uniform(6, 10))

            if retry_buffer:
                saved = store_profiles(retry_buffer, competition_code, season_start_year)
                total_saved += saved
                logger.info(f"  Retry saved {saved} profiles")

            still_failed = len(failed) - len(retry_buffer)
            if still_failed:
                logger.warning(
                    f"  {still_failed} players could not be scraped after retry. "
                    f"Re-run script to pick them up."
                )

        logger.info("=" * 60)
        logger.info(f"  DONE — {total_saved} profiles saved to raw_whoscored_player_profiles")
        logger.info("=" * 60)


    except BrowserGone as e:
        # Stop now rather than burn an hour failing every remaining player.
        # Whatever is buffered is still good, and resume state lives in the
        # database, so re-running picks up from the last saved player.
        logger.error(f"BROWSER DIED — {e}")
        if batch_buffer:
            saved = store_profiles(batch_buffer, competition_code, season_start_year)
            logger.info(f"  Flushed {saved} buffered profiles before exiting")
        logger.error("  Re-run the same command to resume from the last saved player.")
        raise

    except KeyboardInterrupt:
        logger.info("\nInterrupted by user. Flushing buffer before exit...")
        if batch_buffer:
            store_profiles(batch_buffer, competition_code, season_start_year)

    finally:
        driver.quit()



def _warn_on_empty_squads(squad_sizes: dict[str, int]) -> None:
    """Say loudly when a squad page yielded nothing.

    A run that dies partway looks like a success from outside: the last line
    still reads "DONE — N profiles saved", and N is large because the clubs it
    did reach contributed hundreds of rows. Barcelona and Osasuna once ended a
    run with zero profiles between them and nothing said so — every player at
    both clubs then had no canonical record, and a whole XI rendered "Unknown"
    on the pass network until a user noticed.

    COUNTED IN-PROCESS, NOT MATCHED BY NAME AFTERWARDS.

    The first version of this asked the database which clubs had profiles and
    compared those names to the registry. It was wrong twice, in opposite
    directions, because WhoScored uses at least three spellings for the same
    club across its own feeds:

        registry / squad pages    Manchester City   Atletico Madrid
        profile feed              Man City          Atletico
        alias table               both of the above  only the long form

    So it reported Manchester City and United as missing when they had 19 and
    16 profiles, and Atletico and Deportivo as missing when they had 21 and 18.
    A guard that cries wolf is worse than no guard: the next real gap gets
    waved past with the false ones.

    Here the mapping is exact and free — this is the loop that scraped each
    squad, so it knows precisely what each page returned. No names are compared
    at all.
    """
    empty = sorted(name for name, n in squad_sizes.items() if n == 0)
    if not empty:
        logger.info(f"Squad coverage: all {len(squad_sizes)} pages returned players.")
        return

    logger.error("=" * 60)
    logger.error(f"  INCOMPLETE — {len(empty)} of {len(squad_sizes)} squad pages "
                 f"returned NO players:")
    for club in empty:
        logger.error(f"    {club}")
    logger.error("  Those clubs get no profiles, so their players cannot be")
    logger.error("  resolved and will render as 'Unknown' wherever a name is needed.")
    logger.error("  Re-run the same command — resume skips players already done.")
    logger.error("=" * 60)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="WhoScored player profiles scraper")
    ap.add_argument("--competition", default="EPL",
                    help="Competition code from the settings registry")
    ap.add_argument("--season", type=int, default=DEFAULT_SEASON_START_YEAR,
                    help="Season starting year, e.g. 2026 for 2026/27")
    _a = ap.parse_args()
    main(competition_code=_a.competition, season_start_year=_a.season)