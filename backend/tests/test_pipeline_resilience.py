"""
Tests for two failures in the 2026-10-18 Premier League daily run.

  * Step 3 died because understat.com did not answer one page load within
    30 seconds, and there was no second attempt (utils/page_retry.py).
  * The "where do I resume?" lookup sorted the whole event table across every
    league, took 9.1 s against an 8 s limit, and was killed. It is now
    filtered by league and season (run_pipeline.get_ws_events_cutoff).

Run:  python -m pytest tests/test_pipeline_resilience.py -v
"""

import asyncio
import os

# run_pipeline builds the shared Supabase client at import time, which raises
# without credentials. Nothing here touches the network; placeholders let this
# run on a clean checkout and in CI.
os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_KEY", "test-key-not-used")

import pytest  # noqa: E402

from scripts import run_pipeline as rp  # noqa: E402
from utils.page_retry import goto_with_retry  # noqa: E402


# ─── Page loads retry instead of failing the run ───

class FlakyPage:
    """A Playwright page stand-in that times out a set number of times."""

    def __init__(self, failures: int):
        self.failures = failures
        self.calls = 0
        self.timeouts = []

    async def goto(self, url, wait_until=None, timeout=None):
        self.calls += 1
        self.timeouts.append(timeout)
        if self.calls <= self.failures:
            raise TimeoutError("Page.goto: Timeout exceeded.")
        return "loaded"


def run(coro):
    return asyncio.run(coro)


def test_a_single_timeout_no_longer_fails_the_step():
    page = FlakyPage(failures=1)
    assert run(goto_with_retry(page, "https://understat.com/league/EPL/2026",
                               backoff_s=0)) == "loaded"
    assert page.calls == 2


def test_each_attempt_gets_the_longer_timeout():
    page = FlakyPage(failures=0)
    run(goto_with_retry(page, "u", backoff_s=0))
    assert page.timeouts == [60_000]


def test_a_page_that_is_really_down_still_fails_loudly():
    # Continuing with no data would be worse than stopping: the step must
    # raise once the attempts are used up, with the original error.
    page = FlakyPage(failures=3)
    with pytest.raises(TimeoutError):
        run(goto_with_retry(page, "u", attempts=3, backoff_s=0))
    assert page.calls == 3


# ─── The resume lookup is scoped to one league and season ───

class RecordingQuery:
    """Records the PostgREST builder calls and returns one canned row."""

    def __init__(self, log, rows):
        self.log = log
        self.rows = rows
        self.not_ = self

    def __getattr__(self, name):
        def call(*args, **kwargs):
            self.log.append((name, args))
            return self
        return call

    def execute(self):
        return type("Res", (), {"data": self.rows})()


class RecordingClient:
    def __init__(self):
        self.log = []

    def table(self, name):
        self.log.append(("table", (name,)))
        rows = ([{"match_id_ws": "1983613"}]
                if name == "raw_whoscored_events_players"
                else [{"match_date": "2026-10-18"}])
        return RecordingQuery(self.log, rows)


def test_cutoff_is_filtered_by_league_and_season(monkeypatch):
    client = RecordingClient()
    monkeypatch.setattr(rp, "supabase", client)

    rp.get_ws_events_cutoff("EPL", 2026)

    # Without these two filters the lookup returned whichever league was
    # scraped last, and could not use the 0145 index.
    assert ("eq", ("competition_code", "EPL")) in client.log
    assert ("eq", ("season_start_year", 2026)) in client.log


def test_cutoff_still_winds_back_by_the_lookback(monkeypatch):
    monkeypatch.setattr(rp, "supabase", RecordingClient())
    assert rp.get_ws_events_cutoff("EPL", 2026) == rp._with_lookback("2026-10-18")
