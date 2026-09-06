"""
Fantasy service — Manager
===========================
Everything keyed on a manager id: the profile, the season history, the
transfers. FPL calls a manager an "entry"; that word stays in the URLs
(endpoints.py) and out of here.

The manager id is the one thing we ask a user for — it is stored on
`public.profiles.fpl_manager_id` by the frontend connect flow.
"""

from typing import Any

from fantasy.api.client import get_json
from fantasy.api.endpoints import (
    manager_history_url,
    manager_transfers_url,
    manager_url,
)


def get_manager(manager_id: int) -> dict[str, Any]:
    """Profile: team name, manager name, overall points and rank, leagues.

    Raises FplApiError on a 404, which is how an id that does not exist
    presents — worth surfacing to the user as "we couldn't find that team"
    rather than swallowing.
    """
    return get_json(manager_url(manager_id))


def get_manager_history(manager_id: int) -> dict[str, Any]:
    """Per-gameweek history for this season, past seasons, and chips played.

    Three keys: `current` (this season, one row per gameweek), `past` (one row
    per completed season) and `chips`.
    """
    return get_json(manager_history_url(manager_id))


def get_manager_transfers(manager_id: int) -> list[dict[str, Any]]:
    """Every transfer made this season, newest first."""
    return get_json(manager_transfers_url(manager_id))
