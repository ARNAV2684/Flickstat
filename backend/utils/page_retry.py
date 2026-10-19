"""
Lens Data Platform — Page load with retries
============================================
One flaky page load should not fail a whole pipeline run.

On 2026-10-18 the Premier League daily run died in Step 3 because
understat.com/league/EPL/2026 did not answer within 30 seconds, once. The
same page loaded in 7.6 s the night before, LaLiga's page loaded in 7.4 s two
hours later, and it was up again by morning. Nothing was wrong except that
there was no second attempt, so Saturday's xG, the player resolver and the
site refresh all waited a day.

Usage:
    from utils.page_retry import goto_with_retry
    await goto_with_retry(page, url, logger=log)
"""

import asyncio
import logging


async def goto_with_retry(
    page,
    url: str,
    *,
    attempts: int = 3,
    timeout_ms: int = 60_000,
    wait_until: str = "domcontentloaded",
    backoff_s: float = 10.0,
    logger: logging.Logger | None = None,
):
    """Navigate a Playwright page to `url`, retrying on failure.

    Each attempt gets `timeout_ms` (60 s, double the old single 30 s try).
    Between attempts it waits `backoff_s`, then twice that, so a site that is
    briefly slow or rate-limiting gets room to recover. The last failure is
    re-raised unchanged, so a page that is really down still fails the step
    loudly rather than continuing with no data.
    """
    for attempt in range(1, attempts + 1):
        try:
            return await page.goto(url, wait_until=wait_until, timeout=timeout_ms)
        except Exception as e:
            if attempt == attempts:
                raise
            wait = backoff_s * attempt
            if logger:
                logger.warning(
                    f"  Page load failed (attempt {attempt}/{attempts}): "
                    f"{str(e).splitlines()[0]} — retrying in {wait:.0f}s"
                )
            await asyncio.sleep(wait)
