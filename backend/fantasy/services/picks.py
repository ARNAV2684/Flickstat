"""
Fantasy service — Picks
=========================
The squad a manager actually fielded in a gameweek: 15 players, captain and
vice, bench order, and the chip (if any) that was active.

This is the service the suggestion engine leans on — "against the players you
actually own" is only answerable once picks are in hand.
"""

from typing import Any

from fantasy.api.client import get_json
from fantasy.api.endpoints import manager_picks_url


def get_picks(manager_id: int, gameweek: int) -> dict[str, Any]:
    """Raw picks payload for one manager-gameweek.

    Only available once the gameweek's deadline has passed; before that FPL
    returns a 404, which surfaces as FplApiError. Callers wanting "the current
    squad" should ask for the CURRENT gameweek and fall back to the previous
    one when that raises — a pre-deadline 404 is a timing fact, not an error in
    the manager id.
    """
    return get_json(manager_picks_url(manager_id, gameweek))


def get_picked_element_ids(manager_id: int, gameweek: int) -> list[int]:
    """Just the 15 player ids, in FPL's own order (starters 1-11, bench 12-15).

    Order is preserved rather than sorted: position in this list IS the bench
    order, and sorting would silently throw that away.
    """
    payload = get_picks(manager_id, gameweek)
    return [p["element"] for p in payload.get("picks", [])]


def get_captain_id(manager_id: int, gameweek: int) -> int | None:
    """The captained player's element id, or None if the payload has no captain."""
    payload = get_picks(manager_id, gameweek)
    for pick in payload.get("picks", []):
        if pick.get("is_captain"):
            return pick["element"]
    return None
