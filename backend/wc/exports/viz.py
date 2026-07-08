"""
World Cup 2026 — styled pass-network (team) & touch heatmap (player) images
====================================================================
Companion to mplsoccer_export.py's raw-coordinate CSV: renders actual PNG
images at exact 105x68m pitch dimensions.

One-off, read-only, not part of the live pipeline.

Pass network (team-level, via mplsoccer) reuses get_wc_match_pass_network
(p_match_no) — the SAME RPC the app calls — so node positions, pass-volume
sizing, and passer->receiver connections (temporal-proximity inference: a
teammate's touch within 4s of a successful pass, min 2 occurrences) are
byte-identical to what's on-site, not a re-derived approximation. Styled to
match components/match/match-pass-network.tsx (dark background, team
colours, monospace labels).

Heatmap (player-level, via heatmap_render.py) is a PIXEL-FAITHFUL port of
components/player/touch-heatmap.tsx's own renderer — same additive-stamp +
Gaussian-blur + fixed green->yellow->red colour ramp algorithm, not a
generic KDE — so it matches what's already live on player pages for the
same match, at export resolution. See heatmap_render.py for the full port
notes.

Usage (from backend/):
    python -m wc.exports.viz --match-no 82
    python -m wc.exports.viz --match-no 82 --player "De Bruyne"
    python -m wc.exports.viz --match-no 82 --out ./exports
"""

import argparse
import math
import os
import unicodedata
from collections import Counter

import matplotlib
matplotlib.use("Agg")  # headless — no display needed
import matplotlib.pyplot as plt
from mplsoccer import Pitch

from db.client import supabase
from utils.logger import get_logger
from wc.exports.colours import get_match_colours
from wc.exports.heatmap_render import render_player_heatmap
from wc.exports.mplsoccer_export import _resolve_match, _fetch_events, _player_names

# Below this many touches the heatmap is too sparse to read as a real
# operating zone (batch mode skips these players silently; an explicit
# --player request still renders down to MIN_TOUCHES_EXPLICIT so a late
# substitute isn't refused outright).
MIN_TOUCHES_BATCH = 15
MIN_TOUCHES_EXPLICIT = 5


def _slug(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return ascii_name.strip().replace(" ", "_").replace("'", "")

logger = get_logger("wc.exports.viz")

# Flickstat's dark card background (frontend base bg, #1A1819) and the same
# ultra-subtle pitch-line alpha used across components/match/*.
BG_COLOUR = "#1A1819"
LINE_COLOUR = "#FFFFFF"
LINE_ALPHA = 0.10
LABEL_COLOUR = "#FFFFFF"


def _team_colours(home_lens_team_id: str, away_lens_team_id: str) -> tuple[str, str]:
    teams = (
        supabase.table("wc_teams")
        .select("lens_wc_team_id, colour_primary, colour_secondary")
        .in_("lens_wc_team_id", [home_lens_team_id, away_lens_team_id])
        .execute()
    )
    by_id = {t["lens_wc_team_id"]: t for t in (teams.data or [])}
    home = by_id.get(home_lens_team_id, {})
    away = by_id.get(away_lens_team_id, {})
    return get_match_colours(
        home.get("colour_primary"), away.get("colour_primary"), away.get("colour_secondary"),
    )


def _new_pitch() -> tuple[Pitch, plt.Figure, plt.Axes]:
    """A 105x68m pitch, styled to match the app's dark cards."""
    pitch = Pitch(
        pitch_type="opta",
        pitch_color=BG_COLOUR,
        line_color=LINE_COLOUR,
        line_alpha=LINE_ALPHA,
        linewidth=1.2,
        goal_type="box",
        pad_bottom=2, pad_top=2, pad_left=2, pad_right=2,
    )
    # figsize proportional to the real 105x68 aspect ratio.
    fig, ax = pitch.draw(figsize=(10.5, 6.8), tight_layout=True)
    fig.set_facecolor(BG_COLOUR)
    return pitch, fig, ax


# Rough label geometry at the render settings used below (fontsize=8,
# dpi=200, monospace): ~0.65m of pitch per character, centred on the node.
# Used to decide whether two players' labels would ACTUALLY collide if left
# on their own nodes — a flat distance cutoff can't do this: two long
# surnames (e.g. "Tagliafico"/"González") can overlap at ~4m apart, while
# two short ones (e.g. "Rabia"/"Fathy") are perfectly legible at ~7m and
# shouldn't be pulled off their true positions for no reason. Only a small
# safety margin on top of the raw text-width math — NOT a generous "nodes
# are somewhat close" buffer, which was catching pairs (e.g. Alvarez/
# Fernández at 6.7m, node circles ~2.5m apart) whose labels never actually
# touched.
_CHAR_WIDTH_M = 0.65
_LABEL_BUFFER_M = 0.4


def _required_clearance_m(name_a: str, name_b: str) -> float:
    half_a = len(name_a) * _CHAR_WIDTH_M / 2
    half_b = len(name_b) * _CHAR_WIDTH_M / 2
    return half_a + half_b + _LABEL_BUFFER_M


def _spread_labels(players: list[dict]) -> dict[str, tuple[float, float, bool]]:
    """Two players with near-identical average positions (e.g. both
    full-backs, a sub who replaced someone in the same slot) get unreadable
    overlapping labels if placed directly on the node. Cluster players whose
    real-world (metres) distance is under their pair's _required_clearance_m
    (name-length aware, not a flat cutoff — see above), then lay their
    labels out in a horizontal zigzag (alternating above/below the
    cluster's mean position, spaced along x) so no two labels ever share a
    row — a radial spread around the centroid isn't enough on its own: for
    3+ close players it can still put two labels on the same horizontal
    band. Connected back to each node's true (unmoved, data-accurate)
    position with a thin leader line.

    Note: the pitch figure's aspect ratio exactly matches its real-world
    105x68 extent (figsize proportional to pitch dims), so opta 0-100 units
    are pixel-isotropic — spacing the zigzag directly in opta units (rather
    than converting through metres) gives uniform on-screen spacing.
    Returns {player_id: (label_x, label_y, needs_leader_line)}."""
    def to_m(p: dict) -> tuple[float, float]:
        return p["avg_x"] / 100 * 105, p["avg_y"] / 100 * 68

    ids = [p["player_id"] for p in players]
    pos_m = {p["player_id"]: to_m(p) for p in players}
    name_by_id = {p["player_id"]: p["short_name"] for p in players}

    parent = {pid: pid for pid in ids}

    def find(pid: str) -> str:
        while parent[pid] != pid:
            parent[pid] = parent[parent[pid]]
            pid = parent[pid]
        return pid

    def union(a: str, b: str) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[ra] = rb

    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            ax_, ay_ = pos_m[ids[i]]
            bx_, by_ = pos_m[ids[j]]
            required = _required_clearance_m(name_by_id[ids[i]], name_by_id[ids[j]])
            if math.hypot(ax_ - bx_, ay_ - by_) < required:
                union(ids[i], ids[j])

    clusters: dict[str, list[str]] = {}
    for pid in ids:
        clusters.setdefault(find(pid), []).append(pid)

    by_id = {p["player_id"]: p for p in players}
    STEP_X = 7.5   # opta x-units between adjacent zigzag columns
    DY = 5.5       # opta y-units above/below the cluster's mean y

    label_pos: dict[str, tuple[float, float, bool]] = {}
    for members in clusters.values():
        if len(members) == 1:
            pid = members[0]
            p = by_id[pid]
            label_pos[pid] = (p["avg_x"], p["avg_y"], False)
            continue
        members.sort(key=lambda pid: by_id[pid]["avg_x"])
        cx = sum(by_id[m]["avg_x"] for m in members) / len(members)
        cy = sum(by_id[m]["avg_y"] for m in members) / len(members)
        k = len(members)
        for i, pid in enumerate(members):
            lx = cx + (i - (k - 1) / 2) * STEP_X
            ly = cy + (DY if i % 2 == 0 else -DY)
            lx = max(2.0, min(98.0, lx))
            ly = max(2.0, min(98.0, ly))
            label_pos[pid] = (lx, ly, True)
    return label_pos


def render_pass_network(match_no: int, out_dir: str) -> list[str]:
    """One PNG per team — nodes = average pass position (size = pass volume),
    lines = inferred passer->receiver connections (width/opacity = frequency).
    Byte-identical data to the in-app pass network (same RPC)."""
    match = _resolve_match(match_no)
    resp = supabase.rpc("get_wc_match_pass_network", {"p_match_no": match_no}).execute()
    net = resp.data
    if not net:
        raise ValueError(f"No pass network data for match_no={match_no}")

    home_colour, away_colour = _team_colours(match["home_lens_team_id"], match["away_lens_team_id"])
    written: list[str] = []

    for side, team_name, colour in (
        ("home", match["home_team"], home_colour),
        ("away", match["away_team"], away_colour),
    ):
        players = net.get(side, {}).get("players") or []
        connections = net.get(side, {}).get("connections") or []
        if not players:
            logger.warning(f"  no pass-network players for {side} ({team_name}) — skipping")
            continue

        by_id = {p["player_id"]: p for p in players}
        max_passes = max(p["passes"] for p in players) or 1
        max_conn = max((c["count"] for c in connections), default=1) or 1

        pitch, fig, ax = _new_pitch()

        for c in connections:
            a, b = by_id.get(c["from_id"]), by_id.get(c["to_id"])
            if not a or not b:
                continue
            w = c["count"] / max_conn
            pitch.lines(
                a["avg_x"], a["avg_y"], b["avg_x"], b["avg_y"],
                lw=0.5 + w * 5, color=colour, alpha=0.15 + w * 0.55,
                zorder=1, ax=ax, comet=False,
            )

        for p in players:
            norm = p["passes"] / max_passes
            size = (300 + norm * 900)
            pitch.scatter(
                p["avg_x"], p["avg_y"], s=size, color=colour, alpha=0.75,
                edgecolors=BG_COLOUR, linewidth=1.5, zorder=2, ax=ax,
            )

        # Leader lines are deliberately NOT team-coloured — in a dense
        # cluster (3+ players a few metres apart) the pitch is already
        # covered in team-coloured connection lines, so a same-colour
        # leader line is untraceable back to its node. White + dashed +
        # a small anchor dot reads as "this is a label pointer", distinct
        # from the solid tactical connections, regardless of how busy the
        # network is underneath it.
        label_positions = _spread_labels(players)
        for p in players:
            lx, ly, needs_leader = label_positions[p["player_id"]]
            if needs_leader:
                pitch.lines(
                    p["avg_x"], p["avg_y"], lx, ly,
                    lw=0.9, color=LABEL_COLOUR, alpha=0.6, zorder=2.6, ax=ax,
                    comet=False, linestyle=(0, (2, 2)),
                )
                pitch.scatter(
                    p["avg_x"], p["avg_y"], s=14, color=LABEL_COLOUR,
                    alpha=0.9, zorder=2.7, ax=ax,
                )
            pitch.annotate(
                p["short_name"], (lx, ly),
                color=LABEL_COLOUR, ha="center", va="center",
                fontsize=8, fontweight="bold", fontfamily="monospace",
                zorder=3, ax=ax,
            )

        fig.text(0.01, 0.02, f"{team_name} — Passing Network", color=LABEL_COLOUR,
                  fontsize=11, fontweight="bold", fontfamily="monospace", alpha=0.85)
        fig.text(0.99, 0.02, "flickstat.com", color=LABEL_COLOUR,
                  fontsize=8, alpha=0.35, ha="right", fontfamily="monospace")
        # Legend — sits in the figure's own text margin below the pitch,
        # same mechanism as the two labels above (bbox_inches="tight" grows
        # the saved canvas to fit it). Doesn't touch the Pitch object or its
        # axes limits, so the 105x68m playing-surface rendering this export
        # exists for stays exactly as data-accurate as before.
        fig.text(0.5, -0.02, "node size = involvement (pass volume)   ·   line width = connection strength (pass frequency)",
                  color=LABEL_COLOUR, fontsize=7.5, alpha=0.45, ha="center", fontfamily="monospace")

        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, f"match_{match_no}_passnetwork_{team_name.replace(' ', '_')}.png")
        fig.savefig(out_path, dpi=200, facecolor=BG_COLOUR, bbox_inches="tight")
        plt.close(fig)
        logger.info(f"  wrote {out_path}")
        written.append(out_path)

    return written


def render_player_heatmaps(match_no: int, out_dir: str, player_query: str | None = None) -> list[str]:
    """One PNG per PLAYER (not per team) — the same additive-stamp touch
    heatmap the app renders on player pages (heatmap_render.py), not a
    whole-team touch map and not a generic KDE.

    player_query: case-insensitive substring match against the player's
    canonical full_name (e.g. "De Bruyne"). If omitted, renders every player
    who cleared MIN_TOUCHES_BATCH touches in the match (batch/preview mode)."""
    match = _resolve_match(match_no)
    events = _fetch_events(match["match_id_ws"])
    if not events:
        raise ValueError(f"No events for match_no={match_no}")

    player_ids = {e["player_id_ws"] for e in events if e.get("player_id_ws")}
    names = _player_names(player_ids)

    # a player's team for this match = whichever team_name_ws their events
    # were mostly tagged with (own-goal-style mistagging is negligible noise).
    team_by_player: dict[str, str] = {}
    touches_by_player: dict[str, list[tuple[float, float]]] = {}
    for pid in player_ids:
        p_events = [e for e in events if e.get("player_id_ws") == pid]
        team_by_player[pid] = Counter(e["team_name_ws"] for e in p_events).most_common(1)[0][0]
        touches_by_player[pid] = [(e["x"], e["y"]) for e in p_events if e["x"] is not None]

    if player_query:
        q = player_query.casefold()
        target_ids = [pid for pid in player_ids if q in names.get(pid, pid).casefold()]
        if not target_ids:
            raise ValueError(f"No player matching {player_query!r} in match_no={match_no}. "
                              f"Available: {sorted(names.values())}")
        min_touches = MIN_TOUCHES_EXPLICIT
    else:
        target_ids = list(player_ids)
        min_touches = MIN_TOUCHES_BATCH

    written: list[str] = []

    for pid in target_ids:
        player_name = names.get(pid, pid)
        team_name = team_by_player[pid]
        pts = touches_by_player[pid]
        if len(pts) < min_touches:
            logger.warning(f"  {player_name}: only {len(pts)} touches — skipping heatmap")
            continue

        img = render_player_heatmap(pts, player_name, team_name)

        os.makedirs(out_dir, exist_ok=True)
        out_path = os.path.join(out_dir, f"match_{match_no}_heatmap_{_slug(player_name)}.png")
        img.save(out_path)
        logger.info(f"  wrote {out_path}")
        written.append(out_path)

    return written


def main() -> int:
    ap = argparse.ArgumentParser(description="Render styled pass-network (team) + heatmap (player) PNGs (105x68m) for one match.")
    ap.add_argument("--match-no", type=int, required=True)
    ap.add_argument("--player", type=str, default=None,
                     help="Render a heatmap for one player only (substring match, e.g. 'De Bruyne'). "
                          "Omit to batch-render every player who cleared the touch threshold.")
    ap.add_argument("--out", type=str, default="wc/exports/output")
    args = ap.parse_args()

    try:
        render_pass_network(args.match_no, args.out)
        render_player_heatmaps(args.match_no, args.out, args.player)
        return 0
    except ValueError as e:
        logger.error(str(e))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
