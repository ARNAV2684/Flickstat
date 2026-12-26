"""
Tests for the FPL manager history script (scrapers/fpl_managers.py).

No network and no database: FPL payloads are built here, and FakeDb keeps rows
in memory with the same "skip if the key exists" behaviour as Postgres.

Run:  python -m pytest tests/test_fpl_managers.py -v
"""

import os

os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_KEY", "test-key-not-used")

from types import SimpleNamespace  # noqa: E402

import pytest  # noqa: E402

from fantasy.api.client import FplApiError  # noqa: E402
from scrapers import fpl_managers as fm  # noqa: E402

MANAGER = 555
CODES = {i: 1000 + i for i in range(1, 31)}


def _event(n, finished=True, checked=True):
    return {"id": n, "finished": finished, "data_checked": checked,
            "deadline_time": "2026-08-21T17:30:00Z"}


def _history(n):
    return {"event": n, "points": 50 + n, "total_points": 50 * n, "rank": 10,
            "overall_rank": 20, "bank": 5, "value": 1001, "event_transfers": 1,
            "event_transfers_cost": 4, "points_on_bench": 7}


def _picks(captain=3, vice=7, size=15):
    # Reversed, so the tests prove slots come from `position`, not list order.
    return {"active_chip": None, "automatic_subs": [], "picks": [
        {"element": i, "position": i, "multiplier": 2 if i == captain else 1,
         "is_captain": i == captain, "is_vice_captain": i == vice}
        for i in range(size, 0, -1)]}


class FakeQuery:
    def __init__(self, db, table):
        self.db, self.rows = db, db.tables.setdefault(table, [])
        self.table, self.filters, self.op = table, [], None

    def select(self, _columns):
        self.op = lambda hits: hits
        return self

    def eq(self, col, val):
        self.filters.append(lambda r: r.get(col) == val)
        return self

    def in_(self, col, vals):
        self.filters.append(lambda r: r.get(col) in vals)
        return self

    def is_(self, col, _null):
        self.filters.append(lambda r: r.get(col) is None)
        return self

    def limit(self, _n):
        return self

    def insert(self, row):
        def op(_hits):
            new = {"run_id": len(self.rows) + 1, **row}
            self.rows.append(new)
            return [new]
        self.op = op
        return self

    def update(self, values):
        self.op = lambda hits: [r.update(values) or r for r in hits]
        return self

    def upsert(self, rows, on_conflict, ignore_duplicates=False):
        def op(_hits):
            for row in rows if isinstance(rows, list) else [rows]:
                keys = on_conflict.split(",")
                old = next((r for r in self.rows
                            if all(r[k] == row[k] for k in keys)), None)
                if old is None:
                    self.rows.append(dict(row))
                elif not ignore_duplicates:
                    old.update(row)
            return []
        self.op = op
        return self

    def execute(self):
        hits = [r for r in self.rows if all(f(r) for f in self.filters)]
        return SimpleNamespace(data=self.op(hits))


class FakeDb:
    def __init__(self):
        self.tables = {"profiles": [{"fpl_manager_id": MANAGER}]}

    def table(self, name):
        return FakeQuery(self, name)


@pytest.fixture
def world(monkeypatch):
    """A linked manager with GW1-3 settled and GW4 not started."""
    w = SimpleNamespace(
        db=FakeDb(), broken=set(), fetched=[],
        events=[_event(1), _event(2), _event(3), _event(4, False, False)],
        entry={"started_event": 1, "current_event": 3, "leagues": {"classic": [
            {"id": 1, "league_type": "s", "entry_rank": 9, "entry_last_rank": 9},
            {"id": 2, "league_type": "x", "entry_rank": 4, "entry_last_rank": 5},
        ]}},
        history={"current": [_history(1), _history(2), _history(3)],
                 "past": [{"season_name": "2025/26", "total_points": 2000, "rank": 7}]},
        transfers=[{"element_in": 16, "element_out": 2, "element_in_cost": 68,
                    "element_out_cost": 80, "event": 2,
                    "time": "2026-08-28T10:00:00Z"}])

    def picks(_manager, event):
        w.fetched.append(event)
        if event in w.broken:
            raise FplApiError("boom")
        return _picks()

    monkeypatch.setattr(fm, "supabase", w.db)
    monkeypatch.setattr(fm, "get_bootstrap", lambda: {
        "events": w.events,
        "elements": [{"id": i, "code": c} for i, c in CODES.items()]})
    monkeypatch.setattr(fm, "get_manager", lambda _m: w.entry)
    monkeypatch.setattr(fm, "get_manager_history", lambda _m: w.history)
    monkeypatch.setattr(fm, "get_manager_transfers", lambda _m: w.transfers)
    monkeypatch.setattr(fm, "get_picks", picks)
    return w


def _events_saved(w):
    return [r["event"] for r in w.db.tables.get("fpl_manager_gameweeks", [])]


# ─── Building rows ───

def test_only_checked_gameweeks_count_as_settled():
    events = [_event(2), _event(1), _event(3, True, False), _event(4, False, False)]
    assert fm.settled_events(events) == [1, 2]


def test_gameweek_row_stores_codes_in_slot_order():
    row = fm.gameweek_row(MANAGER, 2026, _history(1), _picks(), CODES)
    assert row["pick_codes"] == [1000 + i for i in range(1, 16)]
    assert (row["captain_slot"], row["vice_slot"]) == (3, 7)
    assert row["multipliers"][2] == 2


def test_gameweek_row_keeps_the_two_ranks_apart():
    row = fm.gameweek_row(MANAGER, 2026, _history(1), _picks(), CODES)
    assert (row["gw_rank"], row["overall_rank"]) == (10, 20)


def test_gameweek_row_translates_autosubs():
    picks = _picks() | {"automatic_subs": [{"element_in": 12, "element_out": 4}]}
    row = fm.gameweek_row(MANAGER, 2026, _history(1), picks, CODES)
    assert (row["autosub_in"], row["autosub_out"]) == ([1012], [1004])


def test_gameweek_row_refuses_a_short_squad():
    with pytest.raises(ValueError, match="14 players"):
        fm.gameweek_row(MANAGER, 2026, _history(1), _picks(size=14), CODES)


# ─── Whole runs ───

def test_first_run_backfills_every_settled_gameweek(world):
    fm.run(MANAGER)
    assert _events_saved(world) == [1, 2, 3]
    run = world.db.tables["fpl_ingest_runs"][0]
    assert (run["kind"], run["expected"], run["captured"], run["failed"]) == (
        "backfill", 3, 3, 0)
    assert run["finished_at"]
    assert len(world.db.tables["fpl_manager_transfers"]) == 1
    assert len(world.db.tables["fpl_manager_past_seasons"]) == 1


def test_second_run_fetches_and_adds_nothing(world):
    fm.run(MANAGER)
    before = {t: len(rows) for t, rows in world.db.tables.items()}
    world.fetched.clear()
    fm.run(MANAGER)
    assert world.fetched == []
    assert {t: len(rows) for t, rows in world.db.tables.items()} == before


def test_next_week_adds_only_the_new_gameweek(world):
    fm.run(MANAGER)
    world.fetched.clear()
    world.events[3] = _event(4)
    world.history["current"].append(_history(4))
    world.entry["current_event"] = 4
    fm.run(MANAGER)
    assert world.fetched == [4]
    assert world.db.tables["fpl_ingest_runs"][1]["kind"] == "weekly"
    assert len(world.db.tables["fpl_manager_memberships"]) == 1


def test_a_failed_gameweek_is_logged_then_repaired(world):
    world.broken = {2}
    assert fm.run(MANAGER)["failed"] == 1
    assert _events_saved(world) == [1, 3]
    failure = world.db.tables["fpl_ingest_failures"][0]
    assert (failure["event"], failure["attempts"], failure["resolved_at"]) == (2, 1, None)

    assert fm.run(MANAGER)["failed"] == 1
    assert failure["attempts"] == 2

    world.broken = set()
    assert fm.run(MANAGER)["failed"] == 0
    assert sorted(_events_saved(world)) == [1, 2, 3]
    assert failure["resolved_at"]


def test_late_joiner_is_not_chased_for_earlier_gameweeks(world):
    world.history["current"] = [_history(3)]
    world.entry["started_event"] = 3
    fm.run(MANAGER)
    assert world.fetched == [3]


def test_only_joined_leagues_are_saved(world):
    fm.run(MANAGER)
    rows = world.db.tables["fpl_manager_league_standings"]
    assert [(r["league_id"], r["event"], r["entry_rank"]) for r in rows] == [(2, 3, 4)]


def test_league_ranks_are_skipped_once_the_next_gameweek_starts(world):
    world.entry["current_event"] = 4
    fm.run(MANAGER)
    assert not world.db.tables.get("fpl_manager_league_standings")


def test_dry_run_writes_nothing(world):
    fm.run(MANAGER, dry_run=True)
    assert [t for t, rows in world.db.tables.items() if rows] == ["profiles"]


def test_an_unlinked_manager_is_refused(world):
    with pytest.raises(RuntimeError, match="not linked"):
        fm.run(999)
    assert world.fetched == []
