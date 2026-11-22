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


# ─── An Understat outage must not hold back the results ───
#
# 2026-11-03: Understat refused connections everywhere, Step 3 exited on the
# spot, and 20 matches WhoScored had scores for never reached the site.

@pytest.fixture
def daily_run(monkeypatch):
    """Run run_daily with every step stubbed, recording what actually ran."""
    ran = []

    def sync_step(name):
        def step(*args, **kwargs):
            ran.append(name)
        return step

    def async_step(name, fail):
        async def step(*args, **kwargs):
            ran.append(name)
            if name in fail:
                raise RuntimeError("net::ERR_CONNECTION_TIMED_OUT")
        return step

    def go(fail=(), sync_fail=(), caches_ok=True, understat_up=True):
        import scrapers.understat as us
        monkeypatch.setattr(us, "understat_reachable", lambda *a, **k: understat_up)

        def bsd_step(*args, understat_down=False, **kwargs):
            ran.append("daily_bsd_fallback")
            go.bsd_saw_understat_down = understat_down
            if "daily_bsd_fallback" in sync_fail:
                raise RuntimeError("BSD 403")
        monkeypatch.setattr(rp, "daily_bsd_fallback", bsd_step)

        for name in ("daily_ws_stats", "daily_ws_events", "daily_ws_lineups",
                     "daily_player_resolver", "daily_match_resolver"):
            step = sync_step(name)
            if name in sync_fail:
                def step(*args, _name=name, **kwargs):
                    ran.append(_name)
                    raise RuntimeError("WhoScored blocked")
            monkeypatch.setattr(rp, name, step)
        for name in ("daily_us_stats", "daily_us_shots", "_revalidate_frontend"):
            monkeypatch.setattr(rp, name, async_step(name, fail))
        monkeypatch.setattr(rp, "get_ws_events_cutoff", lambda *a: None)
        monkeypatch.setattr(rp, "get_us_shots_cutoff", lambda *a: None)
        monkeypatch.setattr(rp, "get_latest_match_date", lambda *a: None)
        monkeypatch.setattr(rp, "show_stats", lambda: None)
        monkeypatch.setattr(rp, "_refresh_db_caches", lambda: caches_ok)
        return run(rp.run_daily("EPL"))

    go.ran = ran
    return go


def test_understat_outage_still_reaches_the_resolver_and_the_site(daily_run):
    with pytest.raises(SystemExit):
        daily_run(fail={"daily_us_stats", "daily_us_shots"})
    assert "daily_match_resolver" in daily_run.ran
    assert "_revalidate_frontend" in daily_run.ran


def test_understat_outage_still_ends_the_run_red(daily_run):
    with pytest.raises(SystemExit) as exit_info:
        daily_run(fail={"daily_us_stats"})
    assert exit_info.value.code == 1


def test_a_whoscored_failure_still_stops_the_run(daily_run):
    # WhoScored is the master source: nothing after it should run on its gaps.
    with pytest.raises(SystemExit):
        daily_run(sync_fail={"daily_ws_events"})
    assert "daily_match_resolver" not in daily_run.ran
    assert "_revalidate_frontend" not in daily_run.ran


def test_a_clean_run_does_not_exit(daily_run):
    daily_run()
    assert "_revalidate_frontend" in daily_run.ran


# ─── The BSD fallback (daily step 8) ───

def test_understat_holding_page_skips_its_steps_and_tells_bsd(daily_run):
    # A 200 "We will come back soon" page: no browser step runs, the run
    # still reaches the resolver and the site, step 8 is told Understat is
    # down, and the run ends red because season xG totals did not update.
    with pytest.raises(SystemExit) as exit_info:
        daily_run(understat_up=False)
    assert exit_info.value.code == 1
    assert "daily_us_stats" not in daily_run.ran
    assert "daily_us_shots" not in daily_run.ran
    assert "daily_match_resolver" in daily_run.ran
    assert daily_run.bsd_saw_understat_down is True
    assert "_revalidate_frontend" in daily_run.ran


def test_a_failed_shots_step_counts_as_understat_down(daily_run):
    with pytest.raises(SystemExit):
        daily_run(fail={"daily_us_shots"})
    assert daily_run.bsd_saw_understat_down is True


def test_bsd_runs_after_the_match_resolver(daily_run):
    daily_run()
    assert daily_run.ran.index("daily_bsd_fallback") > daily_run.ran.index("daily_match_resolver")
    assert daily_run.bsd_saw_understat_down is False


def test_a_bsd_failure_does_not_stop_the_run(daily_run):
    with pytest.raises(SystemExit) as exit_info:
        daily_run(sync_fail={"daily_bsd_fallback"})
    assert exit_info.value.code == 1
    assert "_revalidate_frontend" in daily_run.ran
