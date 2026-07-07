"""
Match-viz colour resolution — ported from
frontend/lib/utils/match-colors.ts (getMatchColours + lightenIfVisible).

Kept as a faithful, minimal port (not a reimplementation) so an export's
colours match what the same match would render as in-app: if two teams'
primaries clash, swap the away team to its secondary (or gold as a last
resort); either way, lift any colour that's too dark to read against a dark
background. Hue/saturation preserved — a lifted navy still reads as navy.
"""

import colorsys

CLASH_THRESHOLD = 100
CLASH_FALLBACK = "#FFD700"
MIN_LUMINANCE = 0.12
MAX_LUMINANCE = 0.3


def _parse_hex(hex_str: str) -> tuple[int, int, int]:
    h = hex_str.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _to_hex(r: float, g: float, b: float) -> str:
    clamp = lambda n: max(0, min(255, round(n)))
    return f"#{clamp(r):02x}{clamp(g):02x}{clamp(b):02x}"


def _rgb_distance(a: str, b: str) -> float:
    r1, g1, b1 = _parse_hex(a)
    r2, g2, b2 = _parse_hex(b)
    return ((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2) ** 0.5


def _relative_luminance(hex_str: str) -> float:
    def lin(c: int) -> float:
        s = c / 255
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4
    r, g, b = (lin(c) for c in _parse_hex(hex_str))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def lighten_if_visible(hex_str: str, min_luminance: float = MIN_LUMINANCE) -> str:
    """Push a colour's luminance into [MIN_LUMINANCE, MAX_LUMINANCE] — legible
    on a dark background — preserving hue/saturation. Mirrors the TS original
    exactly (same 0.03 step, same 30-iteration cap, same L clamps)."""
    lum = _relative_luminance(hex_str)
    if min_luminance <= lum <= MAX_LUMINANCE:
        return hex_str

    r, g, b = _parse_hex(hex_str)
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)

    if lum < min_luminance:
        for _ in range(30):
            l = min(l + 0.03, 0.75)
            nr, ng, nb = colorsys.hls_to_rgb(h, l, s)
            candidate = _to_hex(nr * 255, ng * 255, nb * 255)
            if _relative_luminance(candidate) >= min_luminance or l >= 0.75:
                return candidate
        return hex_str

    for _ in range(30):
        l = max(l - 0.03, 0.3)
        nr, ng, nb = colorsys.hls_to_rgb(h, l, s)
        candidate = _to_hex(nr * 255, ng * 255, nb * 255)
        if _relative_luminance(candidate) <= MAX_LUMINANCE or l <= 0.3:
            return candidate
    return hex_str


def get_match_colours(
    home_primary: str | None,
    away_primary: str | None,
    away_secondary: str | None = None,
    fallback: str = "#2e2b2c",
) -> tuple[str, str]:
    """Resolve (home_colour, away_colour) exactly as the app would for this
    match-up: clash-swap the away team off its primary if needed, then lift
    both for dark-background legibility."""
    home = home_primary or fallback
    away = away_primary or fallback

    if _rgb_distance(home, away) <= CLASH_THRESHOLD:
        if away_secondary and _rgb_distance(home, away_secondary) > CLASH_THRESHOLD:
            away = away_secondary
        else:
            away = CLASH_FALLBACK

    return lighten_if_visible(home), lighten_if_visible(away)
