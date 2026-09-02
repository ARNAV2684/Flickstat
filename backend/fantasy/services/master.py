"""
Fantasy — Master Service
==========================
The single import surface for the fantasy flow. Every service function in use
is imported here and re-exported, so callers write:

    from fantasy.services.master import get_manager, get_picks

and never reach into `fantasy.services.<module>` directly. That way the file
layout under `services/` stays ours to rearrange — splitting a service in two
or renaming a module is a change to this file, not to every call site.

THIS FILE HOLDS NO LOGIC. If you find yourself writing a function body here, it
belongs in a service module. Adding a service is three steps: the new file in
`services/`, its URL in `api/endpoints.py`, and its public functions added to
the imports and `__all__` below.

Layering, for anything new (see AGENTS.md):
    endpoints.py  → the URL              (no HTTP, no parsing)
    client.py     → the request          (delay, retry, timeout, JSON)
    services/*.py → the wrapper function (one file per area of the API)
    master.py     → this aggregator
"""

from fantasy.services.bootstrap import (
    get_bootstrap,
    get_current_gameweek,
    get_gameweeks,
    get_players,
    get_teams,
)
from fantasy.services.fixtures import (
    get_fixtures,
    get_team_fixtures,
    get_upcoming_fixtures,
)
from fantasy.services.leagues import (
    get_all_classic_league_standings,
    get_classic_league_standings,
)
from fantasy.services.live import get_live_elements, get_live_gameweek
from fantasy.services.manager import (
    get_manager,
    get_manager_history,
    get_manager_transfers,
)
from fantasy.services.picks import (
    get_captain_id,
    get_picked_element_ids,
    get_picks,
)
from fantasy.services.player import (
    get_player_fixtures,
    get_player_history,
    get_player_summary,
)

__all__ = [
    # bootstrap
    "get_bootstrap",
    "get_current_gameweek",
    "get_gameweeks",
    "get_players",
    "get_teams",
    # fixtures
    "get_fixtures",
    "get_team_fixtures",
    "get_upcoming_fixtures",
    # leagues
    "get_all_classic_league_standings",
    "get_classic_league_standings",
    # live
    "get_live_elements",
    "get_live_gameweek",
    # manager
    "get_manager",
    "get_manager_history",
    "get_manager_transfers",
    # picks
    "get_captain_id",
    "get_picked_element_ids",
    "get_picks",
    # player
    "get_player_fixtures",
    "get_player_history",
    "get_player_summary",
]
