"""
Lens Data Platform — Shared Helpers
=====================================
Reusable utility functions used across scrapers, resolver, and enrichment.
"""

import re
import unicodedata
from datetime import datetime


def normalize_name(name: str) -> str:
    """Normalize a player name for matching.

    Steps:
        1. Lowercase
        2. Remove accents (unicode NFKD decomposition)
        3. Remove punctuation
        4. Collapse whitespace and trim

    Example:
        "Héctor Bellerín" → "hector bellerin"
    """
    if not name:
        return ""

    # Lowercase
    text = name.lower()

    # Special characters that NFKD does NOT decompose
    text = text.replace("ø", "o").replace("Ø", "o")   # Scandinavian o-stroke
    text = text.replace("ß", "ss")                     # German sharp-s
    text = text.replace("ı", "i")                      # Turkish dotless-i

    # Remove accents: decompose unicode, drop combining marks
    text = unicodedata.normalize("NFKD", text)
    text = "".join(ch for ch in text if not unicodedata.combining(ch))

    # Replace hyphens with spaces (before stripping punctuation)
    text = text.replace("-", " ")

    # Remove punctuation (keep letters, digits, spaces)
    text = re.sub(r"[^a-z0-9\s]", "", text)

    # Collapse whitespace
    text = re.sub(r"\s+", " ", text).strip()

    return text


def split_name(full_name: str) -> tuple[str | None, str | None]:
    """Split a full name into (first_name, last_name).

    Simple heuristic: first token = first name, rest = last name.
    Returns (None, None) if name is empty.
    """
    if not full_name or not full_name.strip():
        return None, None

    parts = full_name.strip().split()
    if len(parts) == 1:
        return None, parts[0]

    return parts[0], " ".join(parts[1:])


def parse_dob_age(text: str) -> tuple[str | None, int | None]:
    """Parse DOB and age from Transfermarkt format.

    Handles two formats TM uses:
      - "07/10/1998 (27)"   → DD/MM/YYYY  (current TM format)
      - "Oct 7, 1998 (27)"  → Mon DD, YYYY (older TM format)
    Returns: ('1998-10-07', 27)
    """
    dob = None
    age = None

    if not text:
        return dob, age

    # Current TM format: "DD/MM/YYYY"
    dob_match = re.search(r"(\d{2}/\d{2}/\d{4})", text)
    if dob_match:
        try:
            parsed = datetime.strptime(dob_match.group(1), "%d/%m/%Y")
            dob = parsed.strftime("%Y-%m-%d")
        except ValueError:
            pass

    # Fallback: older TM format "Mon DD, YYYY"
    if not dob:
        dob_match2 = re.search(r"([A-Za-z]{3}\s+\d{1,2},\s*\d{4})", text)
        if dob_match2:
            try:
                parsed = datetime.strptime(dob_match2.group(1), "%b %d, %Y")
                dob = parsed.strftime("%Y-%m-%d")
            except ValueError:
                pass

    # Age pattern: "(NN)"
    age_match = re.search(r"\((\d+)\)", text)
    if age_match:
        age = int(age_match.group(1))

    return dob, age


def parse_market_value(text: str) -> str | None:
    """Clean up market value text. Stored as-is (text column)."""
    if not text or text.strip() == "-":
        return None
    return text.strip()


async def safe_text(locator, default=None):
    """Safely extract inner text from a Playwright locator."""
    try:
        if await locator.count() > 0:
            text = await locator.first.inner_text()
            return text.strip() if text else default
    except Exception:
        pass
    return default


def parse_tm_date(text: str) -> str | None:
    """Parse a standalone Transfermarkt date into ISO 'YYYY-MM-DD'.

    Used for contract expiry, which TM renders in the same two formats as
    date of birth but without the trailing age in brackets:
      - "30/06/2027"     → DD/MM/YYYY (current TM format)
      - "Jun 30, 2027"   → Mon DD, YYYY (older TM format)

    Returns None for the placeholders TM uses when there is no contract on
    record ("-", "?", empty). A player genuinely without a listed contract
    is a real state — youth-team players and free agents — so this must not
    invent a date, and callers must treat None as "unknown", not "expired".
    """
    if not text:
        return None

    cleaned = text.strip()
    if cleaned in {"-", "?", "", "N/A"}:
        return None

    m = re.search(r"(\d{2}/\d{2}/\d{4})", cleaned)
    if m:
        try:
            return datetime.strptime(m.group(1), "%d/%m/%Y").strftime("%Y-%m-%d")
        except ValueError:
            pass

    m2 = re.search(r"([A-Za-z]{3}\s+\d{1,2},\s*\d{4})", cleaned)
    if m2:
        try:
            return datetime.strptime(m2.group(1), "%b %d, %Y").strftime("%Y-%m-%d")
        except ValueError:
            pass

    return None
