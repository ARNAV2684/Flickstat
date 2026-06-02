"""
WC 2026 — ONE-TIME national-team ID harvest (Step 3)
====================================================
Reads the 12 group standings tables off the Transfermarkt World Cup full
schedule page (gesamtspielplan) and extracts (country, group_label, slug,
verein_id) for all 48 teams.

This is a VERIFIED, ONE-TIME job. Its output is frozen by hand into the
WC_TEAMS_2026 constant (wc/scrapers/transfermarkt.py). After that, scrapers
NEVER re-scrape the team list (TM-001-safe).

Why gesamtspielplan and not startseite: the WC competition startseite (.com)
is a sparse hub (Countdown/Schedule/Information); its "Tables" section is an
AJAX tab. The gesamtspielplan page server-renders all 12 group boxes with a
standings table.items per group. (tabelle/ is empty for this comp;
teilnehmer/ lists teams but has no group labels.)

Note: TM serves GERMAN canonical slugs (argentinien, brasilien, curacao). The
verein_id drives the squad page, so slug language is irrelevant.

Verify gates (must all pass before we trust the harvest):
    - verein_id 3437 present  (Argentina)
    - verein_id 32364 present (Curacao)
    - exactly 48 teams, 12 groups A-L, 4 per group

Usage:
    python -m wc.scrapers.harvest_team_ids
"""

import asyncio
import json
import re

from playwright.async_api import async_playwright

from config.settings import TM_BASE_URL, TM_PAGE_DELAY, TM_HEADLESS, USER_AGENT
from utils.logger import get_logger

logger = get_logger("wc.scrapers.harvest_team_ids")

HARVEST_URL = f"{TM_BASE_URL}/world-cup/gesamtspielplan/pokalwettbewerb/FIWC"

VEREIN_HREF_RE = re.compile(r"/([a-z0-9-]+)/[a-z]+/verein/(\d+)")
GROUP_RE = re.compile(r"\bGROUP\s+([A-L])\b", re.IGNORECASE)

EXPECTED_IDS = {"3437": "Argentina", "32364": "Curacao"}


async def accept_consent(page) -> None:
    """Dismiss the Sourcepoint consent modal (fresh contexts get gated)."""
    frame = page.frame_locator("iframe[id^='sp_message_iframe']")
    for sel in ("button[title='Accept & continue']", "button:has-text('Accept')",
                "button:has-text('Akzeptieren')"):
        try:
            loc = frame.locator(sel).first
            await loc.wait_for(state="visible", timeout=4000)
            await loc.click(timeout=4000)
            await page.wait_for_timeout(2000)
            logger.info(f"consent: accepted via {sel!r}")
            return
        except Exception:
            continue
    logger.info("consent: no modal (already accepted or absent)")


async def _row_team(row) -> dict | None:
    """From a standings row, return {country, slug, verein_id} or None."""
    anchors = await row.locator("a[href*='/verein/']").all()
    verein_id = slug = country = None
    for a in anchors:
        href = await a.get_attribute("href") or ""
        m = VEREIN_HREF_RE.search(href)
        if not m:
            continue
        if verein_id is None:
            slug, verein_id = m.group(1), m.group(2)
        txt = (await a.inner_text()).strip()
        if txt and not country:
            country = txt
    if verein_id is None:
        return None
    if not country:
        # fall back to the flag image's title/alt
        img = row.locator("img").first
        if await img.count():
            country = (await img.get_attribute("title")) or (await img.get_attribute("alt")) or ""
            country = country.strip()
    return {"country": country, "slug": slug, "verein_id": verein_id}


async def harvest(page) -> list[dict]:
    teams: list[dict] = []
    boxes = await page.locator("div.box").all()
    logger.info(f"scanning {len(boxes)} div.box containers")

    for box in boxes:
        # header → group letter
        header = ""
        for sel in (".content-box-headline", "h2", ".table-header"):
            loc = box.locator(sel).first
            if await loc.count():
                header = (await loc.inner_text()).strip()
                if header:
                    break
        gm = GROUP_RE.search(header)
        if not gm:
            continue
        group_label = gm.group(1).upper()

        standings = box.locator("table.items").first
        if not await standings.count():
            logger.warning(f"  GROUP {group_label}: no table.items in box")
            continue

        rows = await standings.locator("tbody > tr").all()
        seen_ids: set[str] = set()
        for row in rows:
            t = await _row_team(row)
            if not t or t["verein_id"] in seen_ids:
                continue
            seen_ids.add(t["verein_id"])
            t["group"] = group_label
            teams.append(t)
        logger.info(f"  GROUP {group_label}: {len(seen_ids)} teams")

    return teams


def verify(teams: list[dict]) -> bool:
    ok = True
    ids = {t["verein_id"] for t in teams}

    for vid, name in EXPECTED_IDS.items():
        if vid in ids:
            logger.info(f"  VERIFY OK   {name} ({vid}) present")
        else:
            logger.error(f"  VERIFY FAIL {name} ({vid}) MISSING")
            ok = False

    if len(teams) == 48:
        logger.info("  VERIFY OK   count == 48")
    else:
        logger.error(f"  VERIFY FAIL count == {len(teams)} (expected 48)")
        ok = False

    from collections import Counter
    per_group = Counter(t["group"] for t in teams)
    groups = sorted(per_group)
    if groups == list("ABCDEFGHIJKL"):
        logger.info("  VERIFY OK   groups A-L all present")
    else:
        logger.error(f"  VERIFY FAIL groups = {groups}")
        ok = False
    bad = {g: n for g, n in per_group.items() if n != 4}
    if bad:
        logger.error(f"  VERIFY FAIL groups without exactly 4 teams: {bad}")
        ok = False
    else:
        logger.info("  VERIFY OK   every group has exactly 4 teams")

    return ok


async def main():
    logger.info("=" * 60)
    logger.info("  WC 2026 — TM national-team ID harvest (one-time)")
    logger.info("=" * 60)
    logger.info(f"URL: {HARVEST_URL}")

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=TM_HEADLESS)
        context = await browser.new_context(user_agent=USER_AGENT, locale="en-US")
        page = await context.new_page()
        try:
            await page.goto(HARVEST_URL, wait_until="domcontentloaded", timeout=60000)
            await accept_consent(page)
            await page.wait_for_selector("div.box table.items", timeout=15000)
            await asyncio.sleep(TM_PAGE_DELAY)

            teams = await harvest(page)
            teams.sort(key=lambda t: (t["group"], t["country"]))

            logger.info(f"harvested {len(teams)} teams")
            print(json.dumps(teams, indent=2, ensure_ascii=False))

            logger.info("-" * 60)
            logger.info("VERIFICATION")
            passed = verify(teams)
            logger.info("-" * 60)
            logger.info("RESULT: " + ("PASS — safe to freeze into WC_TEAMS_2026"
                                       if passed else
                                       "FAIL — do NOT freeze; inspect output"))
        finally:
            await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
