"""
Fantasy service — Live
========================
Per-player stats and points for a gameweek in progress.

The payload is one entry per element for the WHOLE game (~700 rows), not per
squad — so a caller wanting a manager's live score joins this against their
picks rather than asking for a manager-scoped endpoint that does not exist.
"""

from typing import Any

from fantasy.api.client import get_json
from fantasy.api.endpoints import live_gameweek_url


def get_live_gameweek(gameweek: int) -> dict[str, Any]:
    """The full live payload for a gameweek."""
    return get_json(live_gameweek_url(gameweek))


def get_live_elements(gameweek: int) -> dict[int, dict[str, Any]]:
    """Live rows keyed by element id — the shape a picks join actually wants.

    The API returns a list, and every caller was going to build this index
    itself; doing it once here keeps that out of the callers.
    """
    payload = get_live_gameweek(gameweek)
    return {row["id"]: row for row in payload.get("elements", [])}
