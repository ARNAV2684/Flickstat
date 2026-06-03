"""
WC 2026 — WhoScored player-profiles scraper (Step 2a, name-search mode)
======================================================================
Target:  the WhoScored profile of every TM player in wc_raw_transfermarkt_players
Output:  wc_raw_whoscored_player_profiles (raw, pure WhoScored data)
Engine:  seleniumbase UC mode (WhoScored is behind Cloudflare; Playwright is
         blocked). Run with WARP OFF — CF challenges WARP exit IPs.

Why name-search (differs from EPL):
  EPL used team -> stageId -> StatisticsFeed. There is NO "World Cup 2026"
  tournament/stageId on WhoScored yet (kickoff 2026-06-11), so we instead search
  each TM player by name and disambiguate. Once WhoScored publishes a WC stage we
  switch events/lineups to the stage-feed approach (separate scraper).

Discovery (verified via _diag_ws, 2026-05-31):
  GET /search/?t=<name+with+plus> -> HTML table  Name | Team | Age, and each
  player row carries a country-flag class (flg-es, flg-ar...). So a single search
  yields player_id + name + club + age + nationality WITHOUT opening profiles.
  We disambiguate against the TM player's name + age (+ nationality), then open
  ONLY the chosen profile.

Depth (verified): the profile's require.config.params['args'].tournaments[] holds
  ~69 stat keys per competition in ONE page load (Offensive/Defensive/Passing/
  Summary all present). The on-page category toggles are client-side column swaps,
  no per-toggle XHR -> capturing the FULL deep stat set costs the same one load.
  We therefore store the WHOLE tournament objects in season_stats_ws.

Coverage expectation: minor-nation players (Curacao, Haiti...) are often NOT on
  WhoScored -> "not found" is normal and fine; the resolver never drops a player
  for missing WS data (TM identity alone is canonical).

Usage:
    python -m wc.scrapers.whoscored_profiles --teams ESP,CUW   # smoke test
    python -m wc.scrapers.whoscored_profiles                   # full 48
    python -m wc.scrapers.whoscored_profiles --limit 5
    python -m wc.scrapers.whoscored_profiles --fresh           # ignore checkpoint
"""

import argparse
import json
import os
import random
import re
import time
import unicodedata

from rapidfuzz import fuzz
from seleniumbase import Driver

from db.client import supabase
from utils.logger import get_logger
from wc.wc_teams import WC_TEAMS_2026

logger = get_logger("wc.scrapers.whoscored_profiles")

WS_BASE = "https://www.whoscored.com"
HEADLESS = False  # UC mode + Cloudflare want a real (non-headless) window

# polite pacing (WhoScored bans fast scrapers); jittered, not fixed cadence
DELAY_BETWEEN_PLAYERS = (4, 7)
BATCH_SIZE = 15
BATCH_COOLDOWN = 25
RESTART_EVERY = 60          # fresh UC browser every N players (stability)

NAME_SCORE_ACCEPT = 80      # rapidfuzz token_sort_ratio floor to accept a match
AGE_TOLERANCE = 1           # WS age vs TM age may differ by 1 (birthday timing)

# Cloudflare / rate-limit recovery (a soft block must never be logged as not_found)
BLOCK_RETRY_PAUSE = 60      # base seconds to pause on a blocked search (x attempt)
BLOCK_MAX_RETRIES = 3       # per-player block retries (pause + re-warm) before giving up
BLOCK_ABORT = 5             # consecutive blocked players -> abort run (resume later)

# checkpoint file: records every processed player_id_tm + outcome so --resume
# never re-searches (a search = 1 page load = ban-risk we don't waste).
PROGRESS_PATH = os.path.join(os.path.dirname(__file__), "_ws_profiles_progress.json")
# manual TM->WS id overrides for players the name-search can't surface/distinguish
OVERRIDES_PATH = os.path.join(os.path.dirname(__file__), "_ws_overrides.json")

FLAG_RE = re.compile(r"\bflg-([a-z]{2}(?:-[a-z]+)?)\b")

# Trailing name suffixes that break WhoScored's all-tokens-must-match search
# (TM "Derrick Etienne Jr." -> WS has "Derrick Etienne"; "Jr" returns 0 rows).
NAME_SUFFIXES = {"jr", "jnr", "sr", "snr", "ii", "iii", "iv"}

# WhoScored search rows carry a country-flag class (flg-es, flg-ar, flg-gb-eng...).
# Map each WC nation (as named in current_international_tm) -> expected flag code,
# used as a POSITIVE disambiguation signal (never a hard filter — dual-nationals
# like Dutch-born Curacao players are flagged 'nl', and age still carries them).
NATION_ISO2 = {
    "Czechia": "cz", "Mexico": "mx", "South Africa": "za", "South Korea": "kr",
    "Bosnia": "ba", "Canada": "ca", "Qatar": "qa", "Switzerland": "ch",
    "Brazil": "br", "Haiti": "ht", "Morocco": "ma", "Scotland": "gb-sct",
    "Australia": "au", "Paraguay": "py", "Turkiye": "tr", "USA": "us",
    "Curacao": "cw", "Ecuador": "ec", "Germany": "de", "Ivory Coast": "ci",
    "Japan": "jp", "Netherlands": "nl", "Sweden": "se", "Tunisia": "tn",
    "Belgium": "be", "Egypt": "eg", "Iran": "ir", "New Zealand": "nz",
    "Cape Verde": "cv", "Saudi Arabia": "sa", "Spain": "es", "Uruguay": "uy",
    "France": "fr", "Iraq": "iq", "Norway": "no", "Senegal": "sn",
    "Algeria": "dz", "Argentina": "ar", "Austria": "at", "Jordan": "jo",
    "Colombia": "co", "DR Congo": "cd", "Portugal": "pt", "Uzbekistan": "uz",
    "Croatia": "hr", "England": "gb-eng", "Ghana": "gh", "Panama": "pa",
}


# ─── HELPERS ────────────────────────────────────────────

# Letters that do NOT decompose under NFKD, so a plain ascii-ignore would DROP
# them and mangle the name (Turkish "Çakır"->"Cakr" => search miss). Map first.
_TRANSLIT = str.maketrans({
    "ı": "i", "İ": "I",                         # Turkish dotless/dotted i
    "ø": "o", "Ø": "O", "æ": "ae", "Æ": "Ae",   # Nordic
    "ł": "l", "Ł": "L",                         # Polish
    "đ": "d", "Đ": "D", "ð": "d", "Ð": "D",     # Croatian/Serbian/Icelandic
    "þ": "th", "Þ": "Th", "ß": "ss", "œ": "oe", "Œ": "Oe",
})


def _ascii(s: str) -> str:
    # apostrophes -> space: WhoScored renders them as a space ("Ngal'ayel" -> "Ngal
    # Ayel", "O'Neill" -> "O Neill"); matching them as a word break aligns both the
    # search query and the name score.
    s = (s or "").translate(_TRANSLIT).replace("'", " ").replace("’", " ")
    return unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", _ascii(s).lower()).strip()


def _is_blocked(driver) -> bool:
    """Reliable CF-interstitial signals only (NOT the 'cloudflare'/'challenge'
    substrings — every WhoScored page embeds CF challenge-platform scripts)."""
    t = (driver.title or "").lower()
    if "just a moment" in t or "attention required" in t or "checking your browser" in t:
        return True
    return len(driver.find_elements(
        "css selector",
        "iframe[src*='challenges.cloudflare.com'], iframe[title*='Cloudflare']")) > 0


def uc_get(driver, url: str, reconnect: float = 6.0) -> bool:
    """Cloudflare-aware navigation via seleniumbase UC reconnect + Turnstile click."""
    try:
        driver.uc_open_with_reconnect(url, reconnect)
    except Exception as e:
        logger.warning(f"uc_open_with_reconnect failed ({e}); plain get()")
        driver.get(url)
    time.sleep(2)
    if _is_blocked(driver):
        try:
            driver.uc_gui_click_captcha()
            time.sleep(3)
        except Exception:
            pass
    return not _is_blocked(driver)


# ─── TARGET PLAYERS (from the TM raw table) ─────────────

def get_target_players(only_fifa: set[str] | None) -> list[dict]:
    """Players to look up = rows in wc_raw_transfermarkt_players, optionally
    filtered to a subset of national teams by FIFA code."""
    verein_filter = None
    if only_fifa:
        verein_filter = [t["verein_id"] for t in WC_TEAMS_2026
                         if t["fifa_code"] in only_fifa]
        if not verein_filter:
            logger.error(f"No verein_ids matched FIFA codes {sorted(only_fifa)}")
            return []

    players: list[dict] = []
    start, page = 0, 1000
    while True:
        q = (supabase.table("wc_raw_transfermarkt_players")
             .select("player_id_tm,name_tm,age_tm,dob_tm,current_international_tm,club_id_tm"))
        if verein_filter:
            q = q.in_("club_id_tm", verein_filter)
        resp = q.range(start, start + page - 1).execute()
        batch = resp.data or []
        players.extend(batch)
        if len(batch) < page:
            break
        start += page
    logger.info(f"Target players: {len(players)}"
                + (f" (teams {sorted(only_fifa)})" if only_fifa else " (all 48)"))
    return players


# ─── SEARCH + DISAMBIGUATION ────────────────────────────

def _parse_search_rows(driver) -> list[dict]:
    """Parse the search-results table into player candidate rows."""
    rows: list[dict] = []
    for a in driver.find_elements("css selector", "a[href*='/players/']"):
        href = a.get_attribute("href") or ""
        m = re.search(r"/players/(\d+)/", href)
        if not m:
            continue
        name = (a.text or "").strip()
        age, flag = None, None
        try:
            tr = a.find_element("xpath", "./ancestor::tr[1]")
            cells = [c.strip() for c in tr.text.split("\n") if c.strip()]
            # row text order: Name | Team | Age
            if cells and cells[-1].isdigit():
                age = int(cells[-1])
            fm = FLAG_RE.search(tr.get_attribute("innerHTML") or "")
            if fm:
                flag = fm.group(1)
        except Exception:
            pass
        rows.append({"player_id_ws": m.group(1), "name": name,
                     "age": age, "flag": flag})
    return rows


def _rank(tm_name: str, tm_age, iso2, rows: list[dict]) -> list[dict]:
    """Score + sort candidates on accent-folded name + nationality + age."""
    qn = _norm(tm_name)
    for r in rows:
        cn = _norm(r["name"])
        # max(sort, set): token_SET handles WhoScored carrying a middle name TM
        # omits (e.g. TM "Aubrey Modiba" vs WS "Aubrey Maphosa Modiba" -> 100),
        # while token_SORT handles pure word-order differences.
        r["name_score"] = max(fuzz.token_sort_ratio(qn, cn),
                              fuzz.token_set_ratio(qn, cn))
        r["age_ok"] = (r["age"] is None or tm_age is None
                       or abs(r["age"] - tm_age) <= AGE_TOLERANCE)
        r["age_exact"] = (r["age"] is not None and tm_age is not None
                          and r["age"] == tm_age)
        r["nat_ok"] = bool(iso2) and r["flag"] == iso2
        # age_match = POSITIVE age corroboration (both ages known + within tol);
        # age_ok = merely "no KNOWN conflict" (also true when an age is unknown).
        r["age_match"] = (r["age"] is not None and tm_age is not None
                          and abs(r["age"] - tm_age) <= AGE_TOLERANCE)
        r["acceptable"] = (r["name_score"] >= NAME_SCORE_ACCEPT and r["age_ok"]
                           and (r["nat_ok"] or r["age_match"]))
    # ACCEPTABLE-FIRST then corroboration-first: a candidate whose KNOWN age
    # conflicts (age_ok=False) can never be accepted (veto) — this stops same-name
    # same-nation impostors of a different age (e.g. a Cruzeiro "Matheus Cunha"
    # age 25 vs the real age-27 one). Then prefer corroboration over raw name.
    rows.sort(key=lambda r: (r["acceptable"], r["nat_ok"] or r["age_match"],
                             r["name_score"], r["age_exact"], r["nat_ok"]),
              reverse=True)
    return rows


def find_ws_player(driver, tm: dict) -> tuple[list[dict], str]:
    """Search WhoScored for the TM player and rank candidates using accent-folded
    name + age + nationality(flag). Returns (ranked_candidates, outcome) with
    outcome ok / not_found / ambiguous. The caller (resolve_profile) opens the top
    candidate(s) — merging same-player split ids when the top group ties.

    Coverage-first: for a corroborated name match we always pick a candidate (a
    top-league squad must hit ~100%); we only return 'ambiguous' when a strong
    name match has NO supporting signal (neither age nor nationality)."""
    tm_name = tm["name_tm"]
    tm_age = tm.get("age_tm")
    iso2 = NATION_ISO2.get(tm.get("current_international_tm") or "")

    def _search(query: str):
        """Returns a list of candidate rows, or None if the search page was
        blocked/degraded. CRITICAL: a Cloudflare/rate-limit page must NOT be
        mistaken for a genuine no-result (that silently mislabels real players as
        'not on WhoScored'). A real results page is titled 'Search results'."""
        # De-hyphenate: WhoScored's search tokenizes on spaces but a hyphenated
        # token ("Min-jae") never matches its indexed "Min"/"Jae" -> Korean (and
        # other hyphenated) names return 0. "Min-jae Kim" -> "Min+jae+Kim" works.
        q_enc = "+".join(_ascii(query).replace("-", " ").split())
        url = f"{WS_BASE}/search/?t={q_enc}"
        if not uc_get(driver, url):
            return None
        time.sleep(1.5)
        if "search results" not in (driver.title or "").lower():
            return None
        return _parse_search_rows(driver)

    def _accepted(ranked: list[dict]) -> bool:
        return bool(ranked and ranked[0]["acceptable"])

    # Query forms, tried in order and ONLY escalated when the prior yields no
    # corroborated match — so Latin names cost a single search; edge cases escalate:
    #   1. TM name as-is
    #   2. reversed token order — WhoScored indexes some nations FAMILY-FIRST
    #      (TM "Min-jae Kim" is listed on WS as "Kim Min-jae"; same for Lee/Son…)
    #   3. last token alone (broad family-name net), disambiguated by age + nationality
    toks = _ascii(tm_name).split()
    # strip trailing suffixes (Jr./Sr./II/III) — they break the WS search
    while toks and toks[-1].lower().strip(".") in NAME_SUFFIXES:
        toks = toks[:-1]
    base = " ".join(toks) or _ascii(tm_name)
    forms = [base]
    if len(toks) >= 2:
        rev = " ".join(reversed(toks))
        if _norm(rev) != _norm(base):
            forms.append(rev)
        if toks[-1] and _norm(toks[-1]) != _norm(base):
            forms.append(toks[-1])

    pool: dict[str, dict] = {}
    saw_page = False
    for i, q in enumerate(forms):
        r = _search(q)
        if r is None:                       # blocked/degraded page
            if i == 0 and not pool:
                return [], "blocked"        # very first query blocked, nothing yet
            continue
        saw_page = True
        for row in r:
            pool.setdefault(row["player_id_ws"], row)
        ranked = _rank(tm_name, tm_age, iso2, list(pool.values()))
        if _accepted(ranked):
            return ranked, "ok"             # corroborated -> stop, no extra searches

    if not pool:
        return ([], "not_found") if saw_page else ([], "blocked")

    ranked = _rank(tm_name, tm_age, iso2, list(pool.values()))
    best = ranked[0]
    if best["name_score"] < NAME_SCORE_ACCEPT:
        return [], "not_found"
    # Strong name match but NOT acceptable = name hit with no positive corroboration
    # OR a KNOWN age conflict (age-veto). Don't store a guess -> flag for review.
    if not best["acceptable"]:
        logger.info("      unacceptable candidates (age-veto / no corroboration): "
            + " ; ".join(
                f"WS{r['player_id_ws']} {_ascii(r['name'])!r} age={r['age']} "
                f"flag={r['flag']} score={r['name_score']} age_ok={r['age_ok']}"
                for r in ranked[:5]))
        return [], "ambiguous"
    return ranked, "ok"


def _sig(r: dict) -> tuple:
    """The disambiguation signal tuple — candidates equal on this are a true tie."""
    return (r["name_score"], r["nat_ok"], r["age_match"], r["age_exact"])


def _tour_key(t: dict) -> tuple:
    """Identity of one tournament row, for de-duping a merged stat list."""
    return (t.get("TournamentId"), t.get("SeasonId"), t.get("StageId"),
            t.get("TeamId"), (t.get("Field") or {}).get("Value"))


def _merge_profiles(profs: list[dict]) -> dict:
    """WhoScored sometimes SPLITS one player across two ids, dividing their
    competitions (e.g. one id has Copa del Rey, the other has LaLiga + UCL). When
    the tied candidates are the same player (same club), union their tournament
    rows so we keep the COMPLETE season — picking one id would drop competitions."""
    def club_apps(p):
        return sum(_apps(t) for t in (p.get("season_stats_ws") or [])
                   if isinstance(t, dict) and not t.get("TeamIsNational"))

    base = max(profs, key=club_apps)            # most complete = canonical id/bio
    seen, merged = set(), []
    for p in [base] + [x for x in profs if x is not base]:
        for t in (p.get("season_stats_ws") or []):
            if not isinstance(t, dict):
                continue
            k = _tour_key(t)
            if k in seen:
                continue
            seen.add(k)
            merged.append(t)
    base["season_stats_ws"] = merged or None

    # recompute headline club + rating from the MERGED set
    club_tours = [t for t in merged if not t.get("TeamIsNational")]
    primary = max(club_tours, key=_apps) if club_tours else None
    if primary:
        base["team_name_ws"] = primary.get("TeamName")
        r = primary.get("Rating")
        base["overall_rating_ws"] = round(float(r), 3) if r else None
    if not base.get("dob_ws"):
        base["dob_ws"] = next((p["dob_ws"] for p in profs if p.get("dob_ws")), None)
    logger.info(f"      merged {len(profs)} split ids -> WS{base['player_id_ws']} "
                f"club={base['team_name_ws']} tours={len(merged)} "
                f"rating={base['overall_rating_ws']}")
    return base


def resolve_profile(driver, ranked: list[dict], tm_dob=None) -> dict | None:
    """Open the best candidate and return its profile. If the top candidates are a
    genuine tie (same name+nationality+age across different WS ids), open each and:
      - if they're the same player (same club, or others empty) -> MERGE their
        tournament rows (WhoScored splits one player's competitions across ids);
      - if they have DIFFERENT clubs with real stats -> likely different people;
        keep the one with most appearances and flag for review."""
    best = ranked[0]
    # only ACCEPTABLE candidates (passed the age-veto + corroboration gate) can
    # form the tie group — never resolve a tie onto an age-mismatched impostor.
    tie_group = [r for r in ranked if r["acceptable"] and _sig(r) == _sig(best)][:3]

    if not tie_group:
        return None
    if len(tie_group) == 1:
        return extract_profile(driver, best["player_id_ws"], best["name"])

    logger.info(f"      tie ({len(tie_group)} candidates) -> opening all")
    natok_by_id = {c["player_id_ws"]: c["nat_ok"] for c in tie_group}
    profs = []
    for cand in tie_group:
        prof = extract_profile(driver, cand["player_id_ws"], cand["name"])
        if prof is not None:
            apps = sum(_apps(t) for t in (prof.get("season_stats_ws") or [])
                       if isinstance(t, dict) and not t.get("TeamIsNational"))
            logger.info(f"        WS{cand['player_id_ws']}: club_apps={apps} "
                        f"club={prof.get('team_name_ws')} dob={prof.get('dob_ws')}")
            profs.append(prof)
        time.sleep(random.uniform(2, 3.5))

    if not profs:
        return None

    # DOB is the DEFINITIVE identity signal. If TM has a dob, use it to pick among
    # the opened candidates (resolves same-name+same-AGE collisions that age can't,
    # e.g. two age-22 Brazilian "Wesley"s — only their dob differs).
    if tm_dob:
        tm_dob = str(tm_dob)
        exact = [p for p in profs if p.get("dob_ws") == tm_dob]
        if len(exact) == 1:
            logger.info(f"      dob-matched WS{exact[0]['player_id_ws']} (dob {tm_dob})")
            return exact[0]
        if len(exact) >= 2:                       # same player split across ids
            return _merge_profiles(exact)
        # tm_dob known but NO candidate matches it -> the real player isn't among
        # these namesakes; don't guess (the override map handles such mononyms).
        logger.warning(f"      tie: no candidate dob == TM {tm_dob} -> SKIP "
                       f"(real player not in results; add to override map if needed)")
        return None

    if len(profs) == 1:
        return profs[0]

    def _club_apps(p):
        return sum(_apps(t) for t in (p.get("season_stats_ws") or [])
                   if isinstance(t, dict) and not t.get("TeamIsNational"))

    clubs = {(p.get("team_name_ws") or "").lower()
             for p in profs if (p.get("season_stats_ws") and p.get("team_name_ws"))}
    if len(clubs) > 1:
        # Different clubs with real stats -> probably DISTINCT people sharing a
        # name+age. Only trust a NATIONALITY-corroborated candidate; if none is
        # nat-corroborated (e.g. TM Brazilian "Rayan" vs only Dutch/Spanish
        # namesakes), skip rather than store the wrong person.
        nat_profs = [p for p in profs if natok_by_id.get(p["player_id_ws"])]
        if not nat_profs:
            logger.warning(f"      tie spans different clubs {clubs}, NONE "
                           "nationality-corroborated -> SKIP (low confidence)")
            return None
        chosen = max(nat_profs, key=_club_apps)
        logger.warning(f"      tie spans different clubs {clubs} -> kept "
                       f"WS{chosen['player_id_ws']} (nat-corroborated, most apps); REVIEW")
        return chosen
    return _merge_profiles(profs)


# ─── PROFILE PARSE (reuses EPL approach; FULL deep stats) ─

def _extract_bio(driver) -> dict:
    """Bio from span.info-label siblings (dob inside <i>, etc.). Ported from EPL."""
    bio: dict = {}
    try:
        for label in driver.find_elements("css selector", "span.info-label"):
            lab = label.text.strip().lower().rstrip(":")
            try:
                parent = label.find_element("xpath", "..")
                value = parent.text.strip()[len(label.text):].strip()
                if "age" in lab:
                    try:
                        dob_raw = parent.find_element("css selector", "i").text.strip()
                        p = dob_raw.split("-")
                        if len(p) == 3:
                            bio["dob"] = f"{p[2]}-{p[1]}-{p[0]}"  # DD-MM-YYYY -> ISO
                    except Exception:
                        pass
                    am = re.search(r"(\d+)\s+years", value)
                    if am:
                        bio["age"] = int(am.group(1))
                elif "height" in lab:
                    bio["height"] = value or None
                elif "nationality" in lab:
                    try:
                        bio["nationality"] = parent.find_element(
                            "css selector", "span.iconize").text.strip() or None
                    except Exception:
                        bio["nationality"] = value or None
                elif "position" in lab:
                    spans = parent.find_elements(
                        "css selector", "span[style*='inline-block']")
                    parts = [s.text.strip().rstrip(",") for s in spans if s.text.strip()]
                    bio["positions"] = ", ".join(parts) if parts else (value or None)
                elif "shirt" in lab or "number" in lab:
                    try:
                        bio["shirt_number"] = int(value)
                    except Exception:
                        bio["shirt_number"] = None
                elif "name" in lab and "current" not in lab:
                    bio["full_name"] = value or None
            except Exception:
                continue
    except Exception as e:
        logger.debug(f"bio extraction error: {e}")
    return bio


def _apps(t: dict) -> int:
    return (t.get("GameStarted") or 0) + (t.get("SubOn") or 0)


def extract_profile(driver, ws_id: str, fallback_name: str) -> dict | None:
    """Open the profile and pull bio + FULL per-tournament stat objects."""
    url = f"{WS_BASE}/players/{ws_id}/show/"
    if not uc_get(driver, url):
        logger.warning(f"      profile blocked for {ws_id}")
        return None
    time.sleep(random.uniform(2, 3.5))

    try:
        args = driver.execute_script("return require.config.params['args'] || null;")
    except Exception:
        args = None
    tournaments = (args or {}).get("tournaments") or []
    if not isinstance(tournaments, list):
        tournaments = []

    bio = _extract_bio(driver)

    # NOTE: an empty profile (no tournaments, no dob) is NOT proof of a wrong match
    # — some real players (e.g. Victor Munoz) genuinely have no WhoScored stats yet.
    # Since the match was already corroborated at search time (name+age+nationality),
    # we store whatever the profile has; empty stats are legitimate missing data.

    # primary = CLUB competition with most appearances. National-team rows do NOT
    # count as club form -> if a player only has national-team tournaments on WS,
    # club/rating stay None (but we still keep the raw rows in season_stats_ws).
    club_tours = [t for t in tournaments
                  if isinstance(t, dict) and not t.get("TeamIsNational")]
    primary = max(club_tours, key=_apps) if club_tours else None

    rating = primary.get("Rating") if primary else None
    team = primary.get("TeamName") if primary else None
    region = next((t.get("RegionName") for t in tournaments
                   if isinstance(t, dict) and t.get("RegionName")), None)
    nationality = region or bio.get("nationality")

    return {
        "player_id_ws":      str(ws_id),
        "name_ws":           fallback_name,
        "full_name_ws":      bio.get("full_name"),
        "team_name_ws":      team,
        "shirt_number_ws":   bio.get("shirt_number"),
        "dob_ws":            bio.get("dob"),
        "age_ws":            bio.get("age"),
        "height_ws":         bio.get("height"),
        "nationality_ws":    nationality,
        "positions_ws":      bio.get("positions"),
        # FULL deep capture: native list -> JSONB ARRAY (NOT json.dumps, which
        # supabase-py would re-encode into a JSONB *string* = double-encoded).
        "season_stats_ws":   tournaments or None,
        "position_stats_ws": None,   # not on profile page
        "strengths_ws":      None,   # not on profile page
        "weaknesses_ws":     None,   # not on profile page
        "style_of_play_ws":  None,   # not on profile page
        "overall_rating_ws": round(float(rating), 3) if rating else None,
    }


# ─── STORE + CHECKPOINT ─────────────────────────────────

def store_profiles(profiles: list[dict]) -> int:
    if not profiles:
        return 0
    supabase.table("wc_raw_whoscored_player_profiles").upsert(
        profiles, on_conflict="player_id_ws").execute()
    return len(profiles)


def _load_progress() -> dict:
    try:
        with open(PROGRESS_PATH, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _load_overrides() -> dict:
    """Manual {player_id_tm: player_id_ws} map (skips the _comment key)."""
    try:
        with open(OVERRIDES_PATH, encoding="utf-8") as f:
            return {k: v for k, v in json.load(f).items() if not k.startswith("_")}
    except Exception:
        return {}


def _save_progress(progress: dict) -> None:
    try:
        with open(PROGRESS_PATH, "w", encoding="utf-8") as f:
            json.dump(progress, f)
    except Exception as e:
        logger.warning(f"could not write progress file: {e}")


# ─── MAIN ───────────────────────────────────────────────

def main(only_fifa: set[str] | None = None, limit: int | None = None,
         fresh: bool = False, reset: bool = False):
    logger.info("=" * 60)
    logger.info("  WC 2026 SCRAPER — WhoScored profiles (name search)")
    logger.info("=" * 60)

    targets = get_target_players(only_fifa)
    if not targets:
        return
    if limit:
        targets = targets[:limit]

    overrides = _load_overrides()
    if overrides:
        logger.info(f"Loaded {len(overrides)} manual WS-id overrides")
    progress = {} if fresh else _load_progress()
    if reset and progress:
        # re-attempt ONLY the selected teams' players (e.g. after a matcher fix),
        # leaving every other team's checkpoint entry intact.
        tids = {t["player_id_tm"] for t in targets}
        cleared = [pid for pid in list(progress) if pid in tids]
        for pid in cleared:
            progress.pop(pid, None)
        logger.info(f"--reset: cleared {len(cleared)} checkpoint entries for the selected teams")
    if progress:
        logger.info(f"Resume: {len(progress)} players already processed (skipping)")
    todo = [t for t in targets if t["player_id_tm"] not in progress]
    logger.info(f"To process this run: {len(todo)}")
    if not todo:
        logger.info("Nothing to do.")
        return

    driver = Driver(uc=True, headless=HEADLESS)
    buffer: list[dict] = []
    counts = {"ok": 0, "not_found": 0, "ambiguous": 0, "error": 0}
    processed_since_restart = 0
    consecutive_blocks = 0

    try:
        logger.info("Warming up on WhoScored homepage...")
        if not uc_get(driver, WS_BASE, reconnect=8.0):
            logger.error("BLOCKED on homepage. Ensure WARP is OFF and headless=False.")
            return
        logger.info("Session warm.")

        for idx, tm in enumerate(todo, 1):
            name = tm["name_tm"]
            logger.info(f"[{idx}/{len(todo)}] {_ascii(name)} "
                        f"(TM age {tm.get('age_tm')}, {tm.get('current_international_tm')})")

            outcome, profile = "error", None
            try:
                # Manual override: scrape the hand-verified WS id directly, skip search.
                ov = overrides.get(tm["player_id_tm"])
                if ov:
                    logger.info(f"      override -> WS {ov} (manual map)")
                    profile = extract_profile(driver, ov, name)
                    if profile:
                        buffer.append(profile)
                        outcome = "ok"
                        logger.info(f"      stored (override): rating={profile['overall_rating_ws']} "
                                    f"club={_ascii(profile['team_name_ws'] or '')} dob={profile['dob_ws']}")
                    else:
                        outcome = "error"
                    counts[outcome] = counts.get(outcome, 0) + 1
                    progress[tm["player_id_tm"]] = outcome
                    processed_since_restart += 1
                    time.sleep(random.uniform(*DELAY_BETWEEN_PLAYERS))
                    continue

                # search with Cloudflare/rate-limit recovery: a blocked search is
                # retried (pause + re-warm), NEVER recorded as not_found.
                ranked, outcome = find_ws_player(driver, tm)
                btry = 0
                while outcome == "blocked" and btry < BLOCK_MAX_RETRIES:
                    btry += 1
                    consecutive_blocks += 1
                    wait = BLOCK_RETRY_PAUSE * btry
                    logger.warning(f"      BLOCKED by Cloudflare/rate-limit -> pause {wait}s "
                                   f"+ re-warm (try {btry}/{BLOCK_MAX_RETRIES})")
                    time.sleep(wait)
                    uc_get(driver, WS_BASE, reconnect=10.0)
                    ranked, outcome = find_ws_player(driver, tm)

                if outcome == "blocked":
                    logger.warning("      still blocked -> leaving UNRECORDED for --resume")
                    if consecutive_blocks >= BLOCK_ABORT:
                        logger.error(f"   {consecutive_blocks} consecutive blocks -> aborting "
                                     "run; rerun with --resume later (check WARP is OFF).")
                        break
                    time.sleep(random.uniform(*DELAY_BETWEEN_PLAYERS))
                    continue   # do NOT record in progress -> resume retries it
                consecutive_blocks = 0

                if ranked and outcome == "ok":
                    b = ranked[0]
                    logger.info(f"      match: WS {b['player_id_ws']} {_ascii(b['name'])!r} "
                                f"age={b['age']} flag={b['flag']} score={b['name_score']}")
                    profile = resolve_profile(driver, ranked, tm.get("dob_tm"))
                    if profile:
                        buffer.append(profile)
                        logger.info(f"      stored: rating={profile['overall_rating_ws']} "
                                    f"club={_ascii(profile['team_name_ws'] or '')} "
                                    f"tours={len(profile['season_stats_ws']) if profile['season_stats_ws'] else 0} "
                                    f"dob={profile['dob_ws']}")
                    else:
                        # resolve_profile declined (e.g. different-club tie with no
                        # nationality-corroborated candidate) -> low-confidence skip
                        outcome = "ambiguous"
                elif outcome == "not_found":
                    logger.info("      not on WhoScored (expected for minor nations)")
                else:
                    logger.info(f"      {outcome} — skipped (manual review)")
            except Exception as e:
                logger.warning(f"      error: {e}")
                outcome = "error"

            counts[outcome] = counts.get(outcome, 0) + 1
            progress[tm["player_id_tm"]] = outcome
            processed_since_restart += 1

            if len(buffer) >= BATCH_SIZE:
                saved = store_profiles(buffer)
                _save_progress(progress)
                logger.info(f"   flushed {saved} profiles; cooldown {BATCH_COOLDOWN}s")
                buffer = []
                time.sleep(BATCH_COOLDOWN)

            time.sleep(random.uniform(*DELAY_BETWEEN_PLAYERS))

            # periodic browser restart for long runs
            if processed_since_restart >= RESTART_EVERY and idx < len(todo):
                logger.info("   restarting UC browser (stability)...")
                if buffer:
                    store_profiles(buffer); buffer = []
                _save_progress(progress)
                try:
                    driver.quit()
                except Exception:
                    pass
                driver = Driver(uc=True, headless=HEADLESS)
                uc_get(driver, WS_BASE, reconnect=8.0)
                processed_since_restart = 0

        if buffer:
            store_profiles(buffer)
        _save_progress(progress)

        logger.info("=" * 60)
        logger.info(f"  DONE — ok:{counts['ok']} not_found:{counts['not_found']} "
                    f"ambiguous:{counts['ambiguous']} error:{counts['error']}")
        logger.info("=" * 60)

    except KeyboardInterrupt:
        logger.info("Interrupted — flushing buffer + progress...")
        if buffer:
            store_profiles(buffer)
        _save_progress(progress)
    finally:
        try:
            driver.quit()
        except Exception:
            pass


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="WC 2026 WhoScored profiles scraper")
    parser.add_argument("--teams", type=str, default=None,
                        help="Comma-separated FIFA codes (e.g. ESP,CUW). Default: all 48.")
    parser.add_argument("--limit", type=int, default=None,
                        help="Cap number of players (smoke convenience)")
    parser.add_argument("--fresh", action="store_true",
                        help="Ignore the checkpoint file and reprocess everyone")
    parser.add_argument("--reset", action="store_true",
                        help="Re-attempt the --teams players even if already in the "
                             "checkpoint (e.g. after a matcher fix), keeping other teams")
    args = parser.parse_args()

    only = {c.strip().upper() for c in args.teams.split(",")} if args.teams else None
    main(only_fifa=only, limit=args.limit, fresh=args.fresh, reset=args.reset)
