"""
Fantasy Premier League — HTTP Client
======================================
The one place the fantasy package talks to the network. Services call
`get_json(url)`; they never import `requests` themselves.

Centralising it means the delay, the retry policy, the timeout and the error
type are decided once. When FPL rate-limits us during a deadline rush, there is
a single function to fix.

Modelled on the BSD client in `wc/scrapers/bsd.py` — same retry shape, tuned
for an unauthenticated public API rather than an allowlisted one.

Usage:
    from fantasy.api.client import get_json
    from fantasy.api.endpoints import bootstrap_url
    data = get_json(bootstrap_url())
"""

import time
from typing import Any

import requests

from config.settings import (
    PL_MAX_RETRIES,
    PL_REQUEST_DELAY,
    PL_REQUEST_TIMEOUT,
    USER_AGENT,
)
from utils.logger import get_logger

logger = get_logger("fantasy.api.client")


class FplApiError(RuntimeError):
    """Any failure to get usable JSON out of the FPL API."""


def get_json(url: str, retries: int | None = None) -> Any:
    """GET `url` and return decoded JSON, with a polite delay and backoff.

    404 is raised immediately rather than retried: for this API it means a real
    "no such manager / no such gameweek", and hammering it four more times just
    turns a clear answer into a slow one.

    429 backs off exponentially WITHOUT consuming the attempt budget the other
    errors share — being throttled is a reason to wait, not a reason to give up.
    """
    attempts = PL_MAX_RETRIES if retries is None else retries
    last_err: Exception | None = None

    for attempt in range(attempts):
        try:
            # Ahead of the call, not after it, so consecutive calls in a loop
            # are spaced whether or not the previous one succeeded.
            time.sleep(PL_REQUEST_DELAY)
            resp = requests.get(
                url,
                headers={"User-Agent": USER_AGENT},
                timeout=PL_REQUEST_TIMEOUT,
            )

            if resp.status_code == 404:
                raise FplApiError(f"404 Not Found: {url}")

            if resp.status_code == 429:
                wait = 2 ** (attempt + 2)
                logger.warning(f"429 rate limited — sleeping {wait}s")
                time.sleep(wait)
                continue

            resp.raise_for_status()
            return resp.json()

        except FplApiError:
            raise  # a definite answer (404) — do not retry it
        except (requests.RequestException, ValueError) as e:
            # ValueError covers a non-JSON body, which is what a maintenance
            # page or an HTML error looks like from here.
            last_err = e
            backoff = 2 ** attempt
            logger.warning(f"GET {url} failed ({e}); retry in {backoff}s")
            time.sleep(backoff)

    raise FplApiError(f"GET {url} exhausted {attempts} attempts: {last_err}")
