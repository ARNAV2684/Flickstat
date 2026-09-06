"""
Fantasy service — Fixtures
============================
The fixture list, with FPL's own difficulty ratings attached. What "an easy
run of games" means comes from here.

Note these are FPL's fixtures with FPL team ids (1-20), not the canonical
`matches` table — resolving the two is a separate job, not this service's.
"""

from typing import Any

from fantasy.api.client import get_json
from fantasy.api.endpoints import fixtures_url


def get_fixtures(gameweek: int | None = None) -> list[dict[str, Any]]:
    """All fixtures, or one gameweek's when `gameweek` is given.

    Unplayed fixtures carry null scores and a null `kickoff_time` when the date
    is still TBC, so callers must not assume either is present.
    """
    return get_json(fixtures_url(gameweek))


def get_upcoming_fixtures(gameweek: int | None = None) -> list[dict[str, Any]]:
    """Fixtures not yet finished — the ones a transfer decision is about."""
    return [f for f in get_fixtures(gameweek) if not f.get("finished")]


def get_team_fixtures(team_id: int, gameweek: int | None = None) -> list[dict[str, Any]]:
    """One club's fixtures, home or away. `team_id` is an FPL team id (1-20)."""
    return [
        f
        for f in get_fixtures(gameweek)
        if f.get("team_h") == team_id or f.get("team_a") == team_id
    ]
