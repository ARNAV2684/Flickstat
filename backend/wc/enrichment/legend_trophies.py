"""
WC 2026 — Legend trophy cabinet (Transfermarkt truth + TheSportsDB images)
==========================================================================
A tribute trophy cabinet for the 48 is_legend players, built so the COUNTS are
100% correct.

  - SOURCE OF TRUTH = Transfermarkt's /erfolge/ (achievements) page: exact trophy
    names, counts and years. We have every legend's player_id_tm.
  - TheSportsDB is used ONLY for the transparent trophy PNG (TM's images have a
    white background); matched per player to the TM trophy by name. Falls back to
    TM's own image when there is no TheSportsDB match.

Curation (TM tells us the category by image path):
  - /images/erfolge/ = TEAM silverware -> keep ALL (complete; never under-count).
    international if the competition is a national-team one, else club.
  - /images/titel/   = INDIVIDUAL award -> keep only the marquee ones (Ballon d'Or,
    The Best, European Golden Shoe); drop the rest (Footballer/Player of the Year,
    Top Scorer, MVP, Golden Boy, Team of the Season...). WC Golden Ball/Boot/Glove
    already live in each legend's wc_player_history honour notes.

Counts come from TM, so they're right by construction (no phantom TheSportsDB
trophies). Stored in wc_player_honours (legend-only); PNGs re-hosted to a bucket.

Usage:
    python -m wc.enrichment.legend_trophies                       # all 48
    python -m wc.enrichment.legend_trophies --players "Lionel Messi"
    python -m wc.enrichment.legend_trophies --stats
    python -m wc.enrichment.legend_trophies --dry-run [--players ...]
"""

import argparse
import asyncio
import re
import unicodedata

import requests
from playwright.async_api import async_playwright
from rapidfuzz import fuzz

from config.settings import TSDB_API_BASE, TSDB_REQUEST_DELAY, USER_AGENT
from db.client import supabase
from utils.logger import get_logger
from wc.scrapers.transfermarkt import accept_consent

log = get_logger("wc.enrichment.legend_trophies")

TROPHY_BUCKET = "wc-sportsdb-trophies"

# marquee individual awards we keep (normalized substring match on the TM name)
_TM_MARQUEE = ["ballon dor", "the best fifa", "golden boot europe"]

# national-team competitions -> category 'international'
_INTERNATIONAL = [
    "world cup", "copa america", "european championship", "european champion",
    "nations league", "africa cup", "asian cup", "gold cup", "confederations",
    "cup of champions", "finalissima", "olympic", "under 20", "under 17", "asian games",
]


def _a(s) -> str:
    return (s or "").encode("ascii", "replace").decode("ascii")


def _fold(s: str) -> str:
    """Accent-fold + lowercase; join apostrophes (d'or -> dor) and turn other
    punctuation into spaces (under-20 -> under 20)."""
    s = "".join(c for c in unicodedata.normalize("NFKD", s or "")
                if not unicodedata.combining(c)).lower()
    s = s.replace("'", "").replace("’", "")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", s)).strip()


def _norm(fold: str) -> str:
    """Drop the stray 'winner' token (TM puts it before OR after the trophy) so the
    canonical key/marquee/international checks are position-independent. 'champion'
    is kept - it distinguishes league titles ('spanish champion')."""
    return re.sub(r"\s+", " ", re.sub(r"\bwinner\b", " ", fold)).strip()


# ─── Transfermarkt /erfolge/ (source of truth) ──────────

def _legends() -> list[dict]:
    """48 legends with player_id_tm + (optional) thesportsdb id + nationality."""
    legs = (supabase.table("wc_players")
            .select("lens_wc_player_id,full_name,nationality").eq("is_legend", True)
            .execute().data or [])
    tm = {e["lens_wc_player_id"]: e["external_id"] for e in
          (supabase.table("wc_player_external_ids").select("lens_wc_player_id,external_id")
           .eq("provider", "transfermarkt").execute().data or [])}
    ts = {e["lens_wc_player_id"]: e["external_id"] for e in
          (supabase.table("wc_player_external_ids").select("lens_wc_player_id,external_id")
           .eq("provider", "thesportsdb").execute().data or [])}
    out = []
    for L in legs:
        tmid = tm.get(L["lens_wc_player_id"])
        if not tmid:
            log.warning(f"  legend has no transfermarkt id: {_a(L['full_name'])}")
            continue
        out.append({**L, "tm_id": tmid, "tsdb_id": ts.get(L["lens_wc_player_id"])})
    return out


def _slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", _fold(name)).strip("-") or "x"


async def scrape_erfolge(page, name: str, tm_id: str) -> list[dict]:
    """Parse the TM achievements page into trophies: name, count, category, years, img."""
    url = f"https://www.transfermarkt.com/{_slug(name)}/erfolge/spieler/{tm_id}"
    await page.goto(url, wait_until="domcontentloaded", timeout=60000)
    await accept_consent(page)
    await page.wait_for_timeout(1200)

    trophies = []
    for box in await page.locator("div.box").all():
        h2 = box.locator("h2").first
        if await h2.count() == 0:
            continue
        head = (await h2.inner_text()).strip()
        m = re.match(r"\s*(\d+)\s*x\s+(.*)", head, re.IGNORECASE)
        if not m:
            continue
        count = int(m.group(1))
        raw = m.group(2).strip()
        img = box.locator("img").first
        src = (await img.get_attribute("src")) if await img.count() else ""
        src = (src or "").replace("//images", "/images")
        is_team = "/erfolge/" in src
        nfold = _norm(_fold(raw))

        if is_team:
            if "club world cup" in nfold or "intercontinental" in nfold:
                cat = "club"               # club competition despite "world cup" in name
            elif any(p in nfold for p in _INTERNATIONAL):
                cat = "international"
            else:
                cat = "club"
        elif any(p in nfold for p in _TM_MARQUEE):
            cat = "individual"
        else:
            continue                       # individual award we deliberately drop

        # seasons + clubs from the box table
        seasons, teams = [], []
        for r in await box.locator("table tr").all():
            tds = await r.locator("td").all()
            if len(tds) >= 2:
                s = (await tds[0].inner_text()).strip()
                t = (await tds[1].inner_text()).strip()
                if s:
                    seasons.append(s)
                if t and t not in teams:
                    teams.append(t)

        trophies.append({"raw_name": raw, "count": count, "category": cat,
                         "tm_img": src or None, "nfold": nfold,
                         "seasons": seasons, "teams": teams})
    return trophies


# ─── TheSportsDB images (per player) ────────────────────

def tsdb_image_map(tsdb_id: str | None) -> list[tuple[str, str, str]]:
    """[(folded_honour, display_honour, trophy_png)] for one player's TSDB honours."""
    if not tsdb_id:
        return []
    try:
        hon = requests.get(f"{TSDB_API_BASE}/lookuphonours.php",
                           params={"id": tsdb_id}, timeout=15).json().get("honours") or []
    except Exception as e:
        log.warning(f"  tsdb honours fetch failed {tsdb_id}: {e}")
        return []
    seen, out = set(), []
    for h in hon:
        name = (h.get("strHonour") or "").strip()
        png = h.get("strHonourTrophy")
        if name and png and name not in seen:
            seen.add(name)
            out.append((_fold(name), name, png))
    return out


# Canonical DISPLAY name (always from TM = truth) + the phrase used to find the
# TheSportsDB image. Keyed on the NORMALIZED TM name (_norm(_fold(raw)): accents
# folded, apostrophes joined, punctuation spaced, the stray 'winner' token removed).
# Unmapped trophies fall back to a cleaned TM name + their own match phrase.
_CANON = {
    "ballon dor": ("Ballon d'Or", "fifa ballon d or"),
    "the best fifa mens player": ("The Best FIFA Men's Player", "fifa the best"),
    "golden boot europe": ("European Golden Shoe", "european golden shoe"),
    "world cup": ("World Cup", "fifa world cup"),
    "copa america": ("Copa América", "copa america"),
    "european championship": ("European Championship", "uefa european championship"),
    "european champion": ("European Championship", "uefa european championship"),
    "uefa nations league": ("UEFA Nations League", "uefa nations league"),
    "africa cup of nations": ("Africa Cup of Nations", "africa cup of nations"),
    "asian cup": ("AFC Asian Cup", "afc asian cup"),
    "gold cup": ("CONCACAF Gold Cup", "concacaf gold cup"),
    "conmebol uefa cup of champions": ("Finalissima", "conmebol uefa cup of champions"),
    "under 20 world cup champion": ("U-20 World Cup", "fifa u20 world cup"),
    "olympic medalist": ("Olympic Games", "soccer olympics"),
    "uefa champions league": ("Champions League", "uefa champions league"),
    "uefa europa league": ("Europa League", "uefa europa league"),
    "fifa club world cup": ("FIFA Club World Cup", "fifa club world cup"),
    "uefa supercup": ("UEFA Super Cup", "uefa super cup"),
    "copa libertadores": ("Copa Libertadores", "copa libertadores"),
    "afc champions league": ("AFC Champions League", "afc champions league"),
    "spanish champion": ("La Liga", "spanish la liga"),
    "english champion": ("Premier League", "english premier league"),
    "italian champion": ("Serie A", "italian serie a"),
    "german champion": ("Bundesliga", "german bundesliga"),
    "french champion": ("Ligue 1", "french ligue 1"),
    "dutch champion": ("Eredivisie", "dutch eredivisie"),
    "portuguese champion": ("Primeira Liga", "portuguese primeira liga"),
    "saudi champion": ("Saudi Pro League", "saudi pro league"),
    "saudi arabian champion": ("Saudi Pro League", "saudi pro league"),
    "turkish champion": ("Süper Lig", "turkish super lig"),
    "croatian champion": ("Croatian Prva Liga", "croatian prva liga"),
    "swiss champion": ("Swiss Super League", "swiss super league"),
    "belgian champion": ("Belgian Pro League", "belgian pro league"),
    "mexican champion": ("Liga MX", "mexican primera league"),
    "spanish cup": ("Copa del Rey", "spanish copa del rey"),
    "english cup": ("FA Cup", "english fa cup"),
    "english fa cup": ("FA Cup", "english fa cup"),
    "portuguese super cup": ("Supertaça", "supertaca candido de oliveira"),
    "portuguese cup": ("Taça de Portugal", "portuguese taca de portugal"),
    "dutch cup": ("KNVB Cup", "dutch knvb cup"),
    "german cup": ("DFB-Pokal", "german dfb pokal"),
    "italian cup": ("Coppa Italia", "italian coppa italia"),
    "french cup": ("Coupe de France", "french coupe de france"),
    "spanish super cup": ("Supercopa de España", "spanish supercopa de espana"),
    "italian super cup": ("Supercoppa Italiana", "italian supercoppa italiana"),
    "english super cup": ("FA Community Shield", "english fa community shield"),
    "english fa community shield": ("FA Community Shield", "english fa community shield"),
    "french super cup": ("Trophée des Champions", "french trophee des champions"),
    "english league cup": ("League Cup", "english football league cup"),
    "mls cup champion": ("MLS Cup", "american mls cup"),
    "supporters shield": ("Supporters' Shield", "american mls supporters shield"),
    "leagues cup": ("Leagues Cup", "leagues cup"),
}


def canon(trophy: dict) -> tuple[str, str]:
    """(display_name, tsdb_match_phrase) for a TM trophy. Display is always TM truth."""
    key = trophy["nfold"]
    if key in _CANON:
        return _CANON[key]
    disp = re.sub(r"\s+", " ", re.sub(r"\bwinner\b", " ", trophy["raw_name"],
                  flags=re.IGNORECASE)).strip()
    disp = disp.title() if disp.isupper() else disp
    return disp, key


def match_png(phrase: str, tsdb: list[tuple[str, str, str]]) -> str | None:
    """Best TheSportsDB transparent PNG for a trophy phrase, or None (-> TM image).
    Match on the CANONICAL phrase only; TheSportsDB never supplies the name."""
    best, best_score = None, 0
    for fold, _disp, png in tsdb:
        score = fuzz.token_set_ratio(phrase, fold)
        if score > best_score:
            best, best_score = png, score
    return best if best_score >= 80 else None


# ─── image re-host (deduped) ────────────────────────────

_img_cache: dict[str, str | None] = {}


def rehost(src_url: str | None) -> str | None:
    if not src_url:
        return None
    if src_url in _img_cache:
        return _img_cache[src_url]
    fname = re.sub(r"\?.*$", "", src_url.rstrip("/").split("/")[-1]) or None
    out = None
    try:
        resp = requests.get(src_url, timeout=30)
        resp.raise_for_status()
        if len(resp.content) >= 100 and fname:
            # namespace TM vs tsdb images so filenames can't collide
            path = ("tsdb/" if "thesportsdb" in src_url else "tm/") + fname
            try:
                supabase.storage.from_(TROPHY_BUCKET).remove([path])
            except Exception:
                pass
            supabase.storage.from_(TROPHY_BUCKET).upload(
                path=path, file=resp.content, file_options={"content-type": "image/png"})
            out = supabase.storage.from_(TROPHY_BUCKET).get_public_url(path)
    except Exception as e:
        log.warning(f"  trophy image re-host failed {src_url}: {e}")
    _img_cache[src_url] = out
    return out


# ─── run ────────────────────────────────────────────────

async def run(players: list[str] | None = None, dry_run: bool = False) -> None:
    log.info("=" * 60)
    log.info("WC 2026 — Legend trophy cabinet (TM truth + TheSportsDB images)")
    log.info("=" * 60)
    legends = _legends()
    if players:
        want = {p.strip().lower() for p in players}
        legends = [L for L in legends if L["full_name"].lower() in want]
    log.info(f"  legends to process: {len(legends)}")

    all_rows = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True)
        ctx = await browser.new_context(user_agent=USER_AGENT, locale="en-US")
        page = await ctx.new_page()
        try:
            for i, L in enumerate(legends, 1):
                try:
                    trophies = await scrape_erfolge(page, L["full_name"], L["tm_id"])
                except Exception as e:
                    log.error(f"  [{i}/{len(legends)}] {_a(L['full_name'])}: erfolge failed: {e}")
                    continue
                tsdb = tsdb_image_map(L.get("tsdb_id"))
                order = {"international": 0, "club": 1, "individual": 2}
                trophies.sort(key=lambda t: (order[t["category"]], -t["count"], t["raw_name"]))
                total = sum(t["count"] for t in trophies)
                log.info(f"  [{i}/{len(legends)}] {_a(L['full_name'])}: "
                         f"{len(trophies)} trophies / {total} won")
                for t in trophies:
                    honour, phrase = canon(t)        # display name = TM truth
                    png = match_png(phrase, tsdb)     # TheSportsDB image only
                    src_label = "tsdb" if png else "tm"
                    log.info(f"        {t['category'][:4]:4} {_a(honour):34} x{t['count']:<2} [{src_label}]")
                    if dry_run:
                        continue
                    teams = (L["nationality"] if t["category"] == "international" and L["nationality"]
                             else ", ".join(t["teams"]) or None)
                    all_rows.append({
                        "lens_wc_player_id": L["lens_wc_player_id"], "honour": honour,
                        "category": t["category"], "times_won": t["count"], "teams": teams,
                        "seasons": ", ".join(t["seasons"]) or None,
                        "trophy_url": rehost(png or t["tm_img"]), "id_honour": None,
                    })
        finally:
            await browser.close()

    if dry_run:
        log.info("DONE (dry-run, nothing written)")
        return
    lids = [L["lens_wc_player_id"] for L in legends]
    for i in range(0, len(lids), 100):
        supabase.table("wc_player_honours").delete().in_(
            "lens_wc_player_id", lids[i:i + 100]).execute()
    for i in range(0, len(all_rows), 500):
        supabase.table("wc_player_honours").insert(all_rows[i:i + 500]).execute()
    log.info(f"DONE — {len(all_rows)} cabinet rows across {len(legends)} legends")


def show_stats() -> None:
    rows = (supabase.table("wc_player_honours").select("lens_wc_player_id,category,times_won,trophy_url")
            .execute().data or [])
    players = len({r["lens_wc_player_id"] for r in rows})
    log.info(f"  wc_player_honours: {len(rows)} rows / {players} legends; "
             f"{sum(1 for r in rows if r['trophy_url'])} with image")
    for cat in ("international", "club", "individual"):
        c = [r for r in rows if r["category"] == cat]
        log.info(f"    {cat:14} {len(c)} types / {sum(r['times_won'] for r in c)} won")


def main() -> None:
    ap = argparse.ArgumentParser(description="WC 2026 legend trophy cabinet")
    ap.add_argument("--players", type=str, default=None)
    ap.add_argument("--stats", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    if args.stats:
        show_stats()
        return
    asyncio.run(run(players=args.players.split(",") if args.players else None,
                    dry_run=args.dry_run))


if __name__ == "__main__":
    main()
