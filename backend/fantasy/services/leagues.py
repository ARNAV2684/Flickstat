"""
Fantasy service — Leagues
===========================
Classic league standings — the mini-league a manager is actually trying to win.

Standings are paged at 50 managers, and `get_all_classic_league_standings`
walks the pages; use it deliberately, since a large public league is hundreds
of requests.
"""

from typing import Any

from fantasy.api.client import get_json
from fantasy.api.endpoints import classic_league_standings_url

# A public league can run to hundreds of thousands of entries. Walking one to
# the end would be a very long, very rude loop, so the pager stops and says so
# rather than quietly running for an hour.
MAX_STANDINGS_PAGES = 20


def get_classic_league_standings(league_id: int, page: int = 1) -> dict[str, Any]:
    """One page of standings (50 managers), plus the league metadata."""
    return get_json(classic_league_standings_url(league_id, page))


def get_all_classic_league_standings(
    league_id: int, max_pages: int = MAX_STANDINGS_PAGES
) -> list[dict[str, Any]]:
    """Walk the pages and return the manager rows, up to `max_pages`.

    Stops on `has_next` being false. Hitting the cap returns what it has rather
    than raising — a truncated mini-league table is still useful, and the
    caller can raise the cap if it genuinely wants more.
    """
    rows: list[dict[str, Any]] = []
    for page in range(1, max_pages + 1):
        payload = get_classic_league_standings(league_id, page)
        standings = payload.get("standings", {})
        rows.extend(standings.get("results", []))
        if not standings.get("has_next"):
            break
    return rows
