"""
Tests for the scraper resume machinery — the two mechanisms that decide
whether a match ever gets fetched again.

Both are regression tests for real data loss:

  * The resume cutoff derived from the NEWEST scraped match, which buried
    every gap behind it as soon as one later match succeeded.
  * The cached payload left on disk by a rejected fetch, which made every
    later run read the same bad file back.

Run:  python -m pytest tests/test_resume_cutoffs.py -v
"""

import os

# Both modules build the shared Supabase client at import time, which raises
# without credentials. The functions under test are pure (or touch only the
# filesystem), so placeholders let this run on a clean checkout and in CI.
os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_KEY", "test-key-not-used")

from scripts.run_pipeline import _with_lookback, RESUME_LOOKBACK_DAYS  # noqa: E402
from scrapers import whoscored_events as we  # noqa: E402


# ─── The cutoff must look BACKWARDS, not just forwards ───
#
# Real losses this prevents:
#   Sunderland v Fulham succeeded on 30 Aug, pushed the cutoff to 30 Aug, and
#   stranded the six other matches played that day.
#   A 31 Aug match set the Understat cutoff to 31 Aug and stranded every La
#   Liga fixture from 24-30 Aug -- 14 matches with no xG, xA or shots.

def test_cutoff_winds_back_by_the_lookback():
    assert _with_lookback("2026-08-31") == "2026-08-17"
    assert _with_lookback("2026-08-30") == "2026-08-16"


def test_the_actual_stranded_matches_come_back_into_range():
    """The two real incidents, expressed as the dates that caused them."""
    # WhoScored: cutoff was set by a 31 Aug match; Real Madrid v Malaga (30
    # Aug) had to be reachable again.
    assert _with_lookback("2026-08-31") < "2026-08-30"
    # Understat: same cutoff, and the hole ran back to 24 Aug.
    assert _with_lookback("2026-08-31") <= "2026-08-24"


def test_lookback_is_at_least_a_week():
    """A window shorter than a long weekend would not have helped."""
    assert RESUME_LOOKBACK_DAYS >= 7


def test_no_cutoff_stays_no_cutoff():
    """None means "scrape everything" — winding it back must not invent one."""
    assert _with_lookback(None) is None


def test_an_unparseable_date_is_passed_through_untouched():
    """Better to hand the scraper what it had than to crash the pipeline."""
    assert _with_lookback("not-a-date") == "not-a-date"


# ─── A rejected payload must not stay on disk ───
#
# soccerdata caches whatever it fetched. Any path that REJECTS a payload has
# to delete it, or "will retry on the next run" is false and the match is
# stuck for good. Only the completeness guard used to do this, so a match
# fetched BEFORE kickoff cached an empty "[]" and was never retried — a
# 4-byte file for Barcelona v Rayo was still on disk days later.

def test_drop_stale_payload_deletes_the_file(tmp_path, monkeypatch):
    payload = tmp_path / "1993920.json"
    payload.write_text("[]", encoding="utf-8")
    monkeypatch.setattr(we, "ws_payload_path", lambda _gid: payload)

    we.drop_stale_payload(1993920, "empty")

    assert not payload.exists(), "a rejected payload must not survive the run"


def test_drop_stale_payload_is_fine_when_there_is_no_file(tmp_path, monkeypatch):
    """Real Madrid v Malaga had no cached file at all — it was never fetched.
    Dropping nothing must not raise."""
    monkeypatch.setattr(we, "ws_payload_path", lambda _gid: tmp_path / "nope.json")
    we.drop_stale_payload(1993924, "empty")  # must not raise


def test_drop_stale_payload_survives_an_unremovable_file(tmp_path, monkeypatch):
    """A locked or read-only file is worth a warning, not a dead pipeline."""
    class Undeletable:
        def exists(self):
            return True

        def unlink(self):
            raise OSError("in use by another process")

    monkeypatch.setattr(we, "ws_payload_path", lambda _gid: Undeletable())
    we.drop_stale_payload(1, "empty")  # must not raise


def test_every_rejection_path_drops_the_payload():
    """
    The bug was one of three exits cleaning up. This asserts all three still
    do, so a fourth rejection path added later without a drop is visible.
    """
    import inspect

    src = inspect.getsource(we.process_match)
    assert src.count("drop_stale_payload(") == 3, (
        "process_match should drop the cached payload on every path that "
        "rejects a fetch — empty events, no real events, and incomplete"
    )
