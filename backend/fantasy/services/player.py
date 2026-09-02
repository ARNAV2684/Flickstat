"""
Fantasy service — Player
==========================
One player's detail: every fixture they have played this season, their past
seasons, and their upcoming fixtures with difficulty.

`bootstrap-static/` carries season TOTALS for every player; this endpoint is
the per-fixture breakdown behind them, and is the only source for a player's
form over a specific run of games.
"""

from typing import Any

from fantasy.api.client import get_json
from fantasy.api.endpoints import player_summary_url


def get_player_summary(player_id: int) -> dict[str, Any]:
    """Full element-summary payload: `history`, `history_past`, `fixtures`."""
    return get_json(player_summary_url(player_id))


def get_player_history(player_id: int) -> list[dict[str, Any]]:
    """This season's per-fixture rows, oldest first.

    A double gameweek gives a player TWO rows for one gameweek, so anything
    aggregating by gameweek must sum rather than assume one row each.
    """
    return get_player_summary(player_id).get("history", [])


def get_player_fixtures(player_id: int) -> list[dict[str, Any]]:
    """This player's upcoming fixtures, with FPL's difficulty rating."""
    return get_player_summary(player_id).get("fixtures", [])
