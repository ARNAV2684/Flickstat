"""
Fantasy service — Bootstrap
=============================
`bootstrap-static/`: the reference data every other service resolves against.
Players ("elements"), clubs, gameweeks ("events"), positions and game settings
all arrive in one payload.

The split-out helpers exist because callers almost never want the whole blob —
they want the players, or the current gameweek — and each would otherwise
re-derive the same `data["elements"]` indexing at its own call site.
"""

from typing import Any

from fantasy.api.client import get_json
from fantasy.api.endpoints import bootstrap_url


def get_bootstrap() -> dict[str, Any]:
    """The full bootstrap-static payload."""
    return get_json(bootstrap_url())


def get_players(bootstrap: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Every FPL player. `element` is FPL's word for a player.

    Every getter here takes an optional pre-fetched `bootstrap` so a caller
    that needs players AND teams AND gameweeks makes one request, not three.
    """
    data = bootstrap or get_bootstrap()
    return data.get("elements", [])


def get_teams(bootstrap: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """The 20 clubs, with FPL's own team ids (1-20, alphabetical — NOT Lens ids)."""
    data = bootstrap or get_bootstrap()
    return data.get("teams", [])


def get_gameweeks(bootstrap: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """All 38 gameweeks ("events"), with deadlines and finished/current flags."""
    data = bootstrap or get_bootstrap()
    return data.get("events", [])


def get_current_gameweek(bootstrap: dict[str, Any] | None = None) -> dict[str, Any] | None:
    """The gameweek in progress, or None between seasons.

    Falls back to the next one when nothing is flagged current — that is the
    state between a gameweek finishing and the next deadline, which is most of
    the week, and returning None there would strand every caller.
    """
    events = get_gameweeks(bootstrap)
    for event in events:
        if event.get("is_current"):
            return event
    for event in events:
        if event.get("is_next"):
            return event
    return None
