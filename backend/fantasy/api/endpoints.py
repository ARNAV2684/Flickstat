"""
Fantasy Premier League — Endpoints
====================================
Every FPL URL the backend knows about, and nothing else. No HTTP, no parsing,
no logic — one function per endpoint, each returning a URL string.

Why a whole module for string building: a provider that renames a path should
cost one line here, not a grep across the services. It also means a service
file never contains a literal path, so reading one tells you WHAT it fetches
without you having to check WHERE from.

Everything is built off `PL_BASE_URL` (see config/settings.py), which must be
the API ROOT including any /api suffix. Trailing slashes on the base are
tolerated; the FPL API itself wants a TRAILING slash on each path, and omitting
it costs a redirect, so the paths here keep theirs.

Usage:
    from fantasy.api.endpoints import manager_url
    url = manager_url(1234567)
"""

from config.settings import PL_BASE_URL


def _url(path: str) -> str:
    """Join a path onto the configured API root.

    Raises here rather than at import time so that importing this module (for
    a test, or for `--help` on a script) does not require the env var — only
    actually asking for a URL does.
    """
    if not PL_BASE_URL:
        raise EnvironmentError(
            "PL_BASE_URL is not set. Add it to backend/.env "
            "(see .env.example) — it must be the FPL API root."
        )
    return f"{PL_BASE_URL.rstrip('/')}/{path.lstrip('/')}"


# ─── Static / global ─────────────────────────────────────────────────

def bootstrap_url() -> str:
    """Players, teams, gameweeks, positions, game settings — one payload.

    The backbone of everything else: element ids returned by picks and live
    only mean something once resolved against this.
    """
    return _url("bootstrap-static/")


def fixtures_url(gameweek: int | None = None) -> str:
    """All fixtures, or just one gameweek's when `gameweek` is given."""
    return _url(f"fixtures/?event={gameweek}") if gameweek else _url("fixtures/")


def player_summary_url(player_id: int) -> str:
    """One player's per-fixture history, past seasons and upcoming fixtures.

    `player_id` is an FPL *element* id (from bootstrap), not a Lens player id.
    """
    return _url(f"element-summary/{player_id}/")


def live_gameweek_url(gameweek: int) -> str:
    """Live per-element stats and points for a gameweek."""
    return _url(f"event/{gameweek}/live/")


# ─── Manager ("entry") ───────────────────────────────────────────────
# FPL calls a manager an "entry" in its URLs. We keep its own vocabulary in the
# path and ours in the function name, which is the whole point of this layer.

def manager_url(manager_id: int) -> str:
    """A manager's profile: name, overall rank, points, classic/h2h leagues."""
    return _url(f"entry/{manager_id}/")


def manager_history_url(manager_id: int) -> str:
    """Gameweek-by-gameweek history for this season, plus past seasons and chips."""
    return _url(f"entry/{manager_id}/history/")


def manager_transfers_url(manager_id: int) -> str:
    """Every transfer the manager has made this season."""
    return _url(f"entry/{manager_id}/transfers/")


def manager_picks_url(manager_id: int, gameweek: int) -> str:
    """The 15 players picked for a gameweek, with captain and bench order.

    Only readable once the gameweek has started — before deadline the API
    returns an error rather than an empty squad.
    """
    return _url(f"entry/{manager_id}/event/{gameweek}/picks/")


# ─── Leagues ─────────────────────────────────────────────────────────

def classic_league_standings_url(league_id: int, page: int = 1) -> str:
    """One page of a classic league's standings (50 managers per page)."""
    return _url(f"leagues-classic/{league_id}/standings/?page_standings={page}")
