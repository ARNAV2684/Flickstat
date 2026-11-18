"""
Tests for the BSD shots fallback (docs/BSD_SHOTS_FALLBACK_PLAN.md).

The coordinate and own-goal conversion lives in SQL (the club_shots view,
migration 0156) and is checked against the database, not here. These cover
the Python around it: what gets stored, which matches fall back, and how BSD
teams and players are linked to ours.

Run:  python -m pytest tests/test_bsd_fallback.py -v
"""

import os

os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_KEY", "test-key-not-used")

import pytest  # noqa: E402

from resolver import resolver_bsd as rb  # noqa: E402
from scrapers import bsd_league as bl  # noqa: E402
from scrapers import understat as us  # noqa: E402
from scripts import run_pipeline as rp  # noqa: E402


# ─── What gets stored ───

SHOT = {"min": 90, "added": 1, "player_id": 505, "home": True, "xg": 0.12,
        "type": "goal", "gtype": "regular", "sit": "assisted", "body": "head",
        "pos": {"x": 11.5, "y": 50.0, "z": 0}, "block": {"x": 9.2, "y": 68.1}}


def test_shot_row_reads_player_id():
    assert bl.shot_row(1, SHOT)["bsd_api_id"] == 505


def test_shot_row_falls_back_to_the_old_pid_field():
    old = {k: v for k, v in SHOT.items() if k != "player_id"} | {"pid": 77}
    assert bl.shot_row(1, old)["bsd_api_id"] == 77


def test_shot_row_keeps_where_the_shot_was_taken_not_the_block():
    row = bl.shot_row(1, SHOT)
    assert (row["pos_x"], row["pos_y"]) == (11.5, 50.0)
    assert (row["block_x"], row["block_y"]) == (9.2, 68.1)


def test_shot_row_keeps_the_minute_as_bsd_sends_it():
    # 90+1' is 90 in Understat too (Phase 0), so nothing is added here.
    row = bl.shot_row(1, SHOT)
    assert (row["minute"], row["added_time"]) == (90, 1)


def test_dedupe_ignores_the_shooter_id():
    a = bl.shot_row(1, SHOT)
    b = bl.shot_row(1, {**SHOT, "player_id": None})
    assert len(bl.dedupe_shots([a, b])) == 1


def test_lineup_players_carry_their_team():
    payload = {"lineups": {
        "home": {"team_id": 17, "players": [{"id": 1, "name": "A"}],
                 "substitutes": [{"id": 2, "name": "B"}]},
        "away": {"team_id": 9, "players": [{"id": 3, "name": "C"}], "substitutes": []},
    }}
    got = {(p["id"], p["_team_id"]) for p in bl.lineup_players(payload)}
    assert got == {(1, 17), (2, 17), (3, 9)}


def test_lineup_players_survive_an_empty_response():
    assert bl.lineup_players({}) == []
    assert bl.lineup_players(None) == []


def test_only_finished_events_count():
    assert bl.is_finished({"status": "finished"})
    assert not bl.is_finished({"status": "postponed"})
    assert not bl.is_finished({"status": "notstarted", "home_score": 0})


# ─── Which matches fall back ───

GAP = [{"lens_match_id": "a", "match_date": "2026-11-18"},
       {"lens_match_id": "b", "match_date": "2026-11-15"}]


def test_understat_down_sends_every_gap_match_to_bsd():
    assert rp.matches_needing_bsd(GAP, True, "2026-11-19") == GAP


def test_understat_up_gives_it_two_days_first():
    got = rp.matches_needing_bsd(GAP, False, "2026-11-19")
    assert [m["lens_match_id"] for m in got] == ["b"]


def test_a_match_understat_never_publishes_still_falls_back():
    # The case decision D5 missed: Understat working, one match never there.
    old = [{"lens_match_id": "x", "match_date": "2026-10-25"}]
    assert rp.matches_needing_bsd(old, False, "2026-11-19") == old


# ─── Understat: down is not the same as quiet ───

class FakeResp:
    def __init__(self, status, text):
        self.status_code, self.text = status, text


def _patch_get(monkeypatch, resp=None, exc=None):
    import requests

    def get(*a, **k):
        if exc:
            raise exc
        return resp
    monkeypatch.setattr(requests, "get", get)


def test_holding_page_with_200_is_not_reachable(monkeypatch):
    _patch_get(monkeypatch, FakeResp(200, "<title>Understat.com</title>We will come back soon"))
    assert us.understat_reachable("EPL", 2026) is False


def test_league_page_with_its_data_is_reachable(monkeypatch):
    _patch_get(monkeypatch, FakeResp(200, "var datesData = JSON.parse('...')"))
    assert us.understat_reachable("EPL", 2026) is True


def test_connection_failure_is_not_reachable(monkeypatch):
    import requests
    _patch_get(monkeypatch, exc=requests.ConnectionError("timed out"))
    assert us.understat_reachable("EPL", 2026) is False


# ─── Linking BSD teams ───

SEASON_TEAMS = {
    "liv": {"Liverpool"},
    "bri": {"Brighton"},
    "mci": {"Manchester City", "Man City"},
    "mun": {"Manchester United", "Man Utd"},
    "hul": {"Hull"},
    "dep": {"Deportivo de A Coruna"},
    "ath": {"Athletic Club"},
    "atm": {"Atletico Madrid"},
    "rma": {"Real Madrid"},
}


@pytest.mark.parametrize("bsd_name, expected", [
    ("Liverpool FC", "liv"),
    ("Brighton & Hove Albion", "bri"),
    ("Manchester United", "mun"),
    ("Manchester City", "mci"),
    ("Hull City", "hul"),
    ("Deportivo La Coruna", "dep"),
    ("Athletic Club", "ath"),
    ("Atlético Madrid", "atm"),
])
def test_bsd_team_names_land_on_the_right_club(bsd_name, expected):
    assert rb.pick_team(bsd_name, SEASON_TEAMS)[0] == expected


def test_an_exact_name_beats_a_longer_name_that_contains_it():
    # Espanyol's Transfermarkt name is "RCD Espanyol Barcelona".
    teams = {"bar": {"Barcelona"}, "esp": {"Espanyol", "RCD Espanyol Barcelona"}}
    assert rb.pick_team("FC Barcelona", teams)[0] == "bar"


def test_racing_santander_is_found_through_its_alias():
    teams = {"rac": {"Racing Santander"}, "rma": {"Real Madrid"}}
    assert rb.pick_team("Real Racing Club", teams)[0] == "rac"


def test_a_name_that_fits_two_clubs_is_refused():
    assert rb.pick_team("Madrid", {"a": {"Real Madrid"}, "b": {"Atletico Madrid"}})[0] is None


def test_a_club_not_in_the_league_is_refused():
    assert rb.pick_team("Wolverhampton Wanderers", SEASON_TEAMS)[0] is None


def test_dates_more_than_three_days_apart_are_measured():
    assert rb.date_gap_days("2026-11-08T20:00:00+00:00", "2026-11-08") == 0
    assert rb.date_gap_days("2026-10-21", "2026-09-16") == 35


# ─── Linking BSD players through the shared lineup ───

LINEUP = [
    {"player_id_ws": "1", "player_name_ws": "Bruno Fernandes", "shirt_number_ws": 8},
    {"player_id_ws": "2", "player_name_ws": "Kobbie Mainoo", "shirt_number_ws": 37},
    {"player_id_ws": "3", "player_name_ws": "Diogo Dalot", "shirt_number_ws": 2},
]


def bsd(name, shirt, short=None):
    return {"name": name, "short_name": short, "raw_payload": {"jersey_number": shirt}}


def test_shirt_number_and_name_link_a_player():
    assert rb.match_in_lineup(bsd("Bruno Miguel Borges Fernandes", 8, "B. Fernandes"),
                              LINEUP)["player_id_ws"] == "1"


def test_a_near_exact_name_links_even_if_the_shirt_differs():
    assert rb.match_in_lineup(bsd("Kobbie Mainoo", 99), LINEUP)["player_id_ws"] == "2"


def test_the_right_shirt_on_the_wrong_name_is_refused():
    assert rb.match_in_lineup(bsd("Leny Yoro", 8), LINEUP) is None


def test_two_candidates_is_a_guess_and_is_refused():
    twins = LINEUP + [{"player_id_ws": "9", "player_name_ws": "Bruno Fernandes", "shirt_number_ws": 18}]
    assert rb.match_in_lineup(bsd("Bruno Fernandes", None), twins) is None
