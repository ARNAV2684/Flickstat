"""
World Cup 2026 — mplsoccer-ready event export
================================================
One-off export utility for an external partner (analyst) who wants raw event
coordinates to render their own pass-network / heatmap visuals — masked under
their own field-tracking data — sized to a real 105x68m pitch via mplsoccer.

NOT part of the live scrape/resolver pipeline. Read-only: touches no `wc_`
table, writes nothing back to Supabase. Safe to run any time, any number of
times.

Why this needs no conversion work on our side:
  Our WhoScored event coordinates (`wc_raw_whoscored_events_players.x/y/
  end_x/end_y`) are already a clean 0-100 x 0-100 grid — the standard "Opta"
  coordinate convention. mplsoccer has native support for this
  (`Pitch(pitch_type='opta')`), so handing over the raw 0-100 values is
  equivalent to handing over meter-accurate data: their own mplsoccer Pitch
  object does the real-dimension mapping (105x68, or any size they choose)
  internally. We ALSO include a pre-scaled *_m column (naive 105x68 linear
  rescale) as a convenience, in case they'd rather skip loading pitch_type=
  'opta' themselves and just use meters directly. Both are equivalent for a
  standard pitch; the Opta columns are the authoritative ones.

  Note: this script only exports WhoScored event data (passes + all touches),
  which covers heatmaps and pass networks. BSD shot coordinates use a
  DIFFERENT, unconfirmed convention (not a clean 0-100 grid — spot-checked
  and ruled out) and are deliberately NOT exported here.

Usage (from backend/):
    python -m wc.exports.mplsoccer_export --match-no 82
    python -m wc.exports.mplsoccer_export --match-no 82 --team Belgium
    python -m wc.exports.mplsoccer_export --match-no 82 --out ./exports
"""

import argparse
import os

from db.client import supabase
from utils.logger import get_logger

logger = get_logger("wc.exports.mplsoccer_export")

# Standard FIFA pitch dimensions in meters — matches mplsoccer's own default
# for a "real" (non-Opta-normalized) pitch and is the analyst's stated target.
PITCH_LENGTH_M = 105.0
PITCH_WIDTH_M = 68.0


def _resolve_match(match_no: int) -> dict:
    """match_no -> {lens_wc_match_id, match_id_ws, home_team, away_team}."""
    m = (
        supabase.table("wc_matches")
        .select("lens_wc_match_id, home_team_id, away_team_id")
        .eq("match_no", match_no)
        .maybe_single()
        .execute()
    )
    if not m.data:
        raise ValueError(f"No wc_matches row for match_no={match_no}")
    lens_match_id = m.data["lens_wc_match_id"]

    bridge = (
        supabase.table("wc_match_external_ids")
        .select("external_id, provider_home, provider_away")
        .eq("lens_wc_match_id", lens_match_id)
        .eq("provider", "whoscored")
        .maybe_single()
        .execute()
    )
    if not bridge.data:
        raise ValueError(
            f"No WhoScored bridge for match_no={match_no} — events likely "
            "not scraped/resolved yet for this match."
        )

    return {
        "lens_wc_match_id": lens_match_id,
        "match_id_ws": bridge.data["external_id"],
        "home_team": bridge.data["provider_home"],
        "away_team": bridge.data["provider_away"],
        "home_lens_team_id": m.data.get("home_team_id"),
        "away_lens_team_id": m.data.get("away_team_id"),
    }


def _fetch_events(match_id_ws: str) -> list[dict]:
    """All event rows for this WhoScored match, paginated (>1000 rows common)."""
    out: list[dict] = []
    offset = 0
    while True:
        res = (
            supabase.table("wc_raw_whoscored_events_players")
            .select(
                "player_id_ws, team_name_ws, minute, second, period, "
                "event_type, outcome, x, y, end_x, end_y, is_key_pass, "
                "is_progressive, is_shot_assist"
            )
            .eq("match_id_ws", match_id_ws)
            .range(offset, offset + 999)
            .execute()
        )
        if not res.data:
            break
        out.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    return out


def _player_names(player_ids_ws: set[str]) -> dict[str, str]:
    """player_id_ws -> canonical full_name (falls back to the raw id string
    for the small number of players not yet bridged — see resolver Phase 6)."""
    if not player_ids_ws:
        return {}
    names: dict[str, str] = {}
    ids = list(player_ids_ws)
    for i in range(0, len(ids), 200):
        chunk = ids[i:i + 200]
        bridges = (
            supabase.table("wc_player_external_ids")
            .select("external_id, lens_wc_player_id")
            .eq("provider", "whoscored")
            .in_("external_id", chunk)
            .execute()
        )
        lens_by_ws = {b["external_id"]: b["lens_wc_player_id"] for b in (bridges.data or [])}
        if lens_by_ws:
            players = (
                supabase.table("wc_players")
                .select("lens_wc_player_id, full_name")
                .in_("lens_wc_player_id", list(lens_by_ws.values()))
                .execute()
            )
            name_by_lens = {p["lens_wc_player_id"]: p["full_name"] for p in (players.data or [])}
            for ws_id, lens_id in lens_by_ws.items():
                if lens_id in name_by_lens:
                    names[ws_id] = name_by_lens[lens_id]
    return names


def _to_meters(v: float | None, scale: float) -> float | None:
    return None if v is None else round(v / 100.0 * scale, 2)


def export_match(match_no: int, out_dir: str, team_filter: str | None = None) -> str:
    """Writes one CSV: every WhoScored event for the match, in both the raw
    0-100 Opta convention and a pre-scaled 105x68m convenience column.
    Returns the output file path."""
    match = _resolve_match(match_no)
    logger.info(
        f"match_no={match_no} -> WhoScored match_id_ws={match['match_id_ws']} "
        f"({match['home_team']} v {match['away_team']})"
    )

    events = _fetch_events(match["match_id_ws"])
    if not events:
        raise ValueError(
            f"No WhoScored events found for match_id_ws={match['match_id_ws']} "
            "— check the pipeline has actually scraped this match yet."
        )
    logger.info(f"  {len(events)} raw events")

    if team_filter:
        events = [e for e in events if e["team_name_ws"] == team_filter]
        logger.info(f"  {len(events)} after filtering to team={team_filter!r}")
        if not events:
            available = sorted({e["team_name_ws"] for e in _fetch_events(match["match_id_ws"])})
            raise ValueError(f"No events for team={team_filter!r}. Available: {available}")

    names = _player_names({e["player_id_ws"] for e in events if e.get("player_id_ws")})

    import pandas as pd

    rows = []
    for e in events:
        rows.append({
            "player_id_ws": e["player_id_ws"],
            "player_name": names.get(e["player_id_ws"], e["player_id_ws"]),
            "team": e["team_name_ws"],
            "minute": e["minute"],
            "second": e["second"],
            "period": e["period"],
            "event_type": e["event_type"],
            "outcome": e["outcome"],
            # Raw Opta 0-100 convention — load directly into
            # mplsoccer.Pitch(pitch_type='opta') for exact real-dimension rendering.
            "x_opta": e["x"],
            "y_opta": e["y"],
            "end_x_opta": e["end_x"],
            "end_y_opta": e["end_y"],
            # Convenience pre-scaled meters (105x68) — equivalent to the above
            # once loaded via pitch_type='opta'; provided so meters are usable
            # without loading mplsoccer at all, if that's preferred.
            "x_m": _to_meters(e["x"], PITCH_LENGTH_M),
            "y_m": _to_meters(e["y"], PITCH_WIDTH_M),
            "end_x_m": _to_meters(e["end_x"], PITCH_LENGTH_M),
            "end_y_m": _to_meters(e["end_y"], PITCH_WIDTH_M),
            "is_key_pass": e["is_key_pass"],
            "is_progressive": e["is_progressive"],
            "is_shot_assist": e["is_shot_assist"],
        })
    df = pd.DataFrame(rows).sort_values(["team", "player_name", "minute", "second"])

    os.makedirs(out_dir, exist_ok=True)
    suffix = f"_{team_filter.replace(' ', '_')}" if team_filter else ""
    out_path = os.path.join(out_dir, f"match_{match_no}_events{suffix}.csv")
    df.to_csv(out_path, index=False)
    logger.info(f"  wrote {len(df)} rows -> {out_path}")

    n_passes = int((df["event_type"] == "Pass").sum())
    n_touches = len(df)
    logger.info(f"  usable for: heatmap ({n_touches} touches), pass network ({n_passes} pass events)")
    return out_path


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Export WhoScored event coordinates (Opta 0-100 + 105x68m) for one match."
    )
    ap.add_argument("--match-no", type=int, required=True, help="Canonical FIFA match number (1-104)")
    ap.add_argument("--team", type=str, default=None, help="Filter to one team's events only (exact WhoScored team name)")
    ap.add_argument("--out", type=str, default="wc/exports/output", help="Output directory")
    args = ap.parse_args()

    try:
        export_match(args.match_no, args.out, args.team)
        return 0
    except ValueError as e:
        logger.error(str(e))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
