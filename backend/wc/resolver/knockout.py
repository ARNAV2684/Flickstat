"""
World Cup 2026 — Knockout team resolution
=========================================
Writes `home_team_id` / `away_team_id` onto `wc_matches` knockout rows once the
inputs are known, so the knockout flow is wired in the DB exactly like the group
stage (no frontend-only band-aid). Idempotent / re-runnable — only ever fills a
NULL slot, never overwrites.

Two slot kinds:
  • Group seeds   "Winner Group X" / "Runner-up Group X" / "3rd Group W/X/Y/Z/V"
        → from `wc_group_standings` (rank 1 / 2 / the best-third allocation).
  • Match feeders "Winner Match N" / "Loser Match N"
        → from match N's result in `wc_matches` (this is what recurs each round).

Runs inside pipeline Step 1 (before the BSD bridge + match-state sync), so a
freshly-resolved fixture gets its `bsd_event_id` + kickoff the same cycle.

Standalone:  python -m wc.resolver.knockout [--dry-run]
"""

import argparse
import re

from db.client import supabase
from utils.logger import get_logger

log = get_logger("wc.resolver.knockout")

# Best-third → R32 slot allocation for the FINAL qualifying set — groups
# B, D, E, F, I, J, K, L (FIFA "Combination 67"). Ported verbatim from the
# validated frontend resolver (frontend/lib/wc/bracket/tournament.ts). Keyed by
# the exact "3rd Group …" slot label; value = the group whose 3rd fills it.
THIRD_PLACE_ALLOCATION = {
    "3rd Group A/B/C/D/F": "D",
    "3rd Group C/D/F/G/H": "F",
    "3rd Group C/E/F/H/I": "E",
    "3rd Group E/H/I/J/K": "K",
    "3rd Group B/E/F/I/J": "B",
    "3rd Group A/E/H/I/J": "I",
    "3rd Group E/F/G/I/J": "J",
    "3rd Group D/E/I/J/L": "L",
}
# The qualifying-third group set the allocation above was built for.
ALLOCATION_THIRDS = ["B", "D", "E", "F", "I", "J", "K", "L"]

_GROUP_RE = re.compile(r"^(Winner|Runner-up) Group ([A-L])$", re.I)
_MATCH_RE = re.compile(r"^(Winner|Loser) Match (\d+)$", re.I)
_THIRD_RE = re.compile(r"^3rd Group ", re.I)


def _load_group_standings() -> dict[str, list[dict]]:
    """{group_label(upper): [standing rows]} — final ranks per group."""
    groups = supabase.table("wc_groups").select("wc_group_id,group_label").execute().data or []
    label_by_id = {g["wc_group_id"]: g["group_label"] for g in groups}
    rows = (
        supabase.table("wc_group_standings")
        .select("wc_group_id,lens_wc_team_id,rank_in_group,played,points,gd,gf")
        .execute()
        .data
        or []
    )
    by_group: dict[str, list[dict]] = {}
    for r in rows:
        lbl = label_by_id.get(r["wc_group_id"])
        if lbl:
            by_group.setdefault(lbl.upper(), []).append(r)
    return by_group


def _build_resolver(by_group: dict[str, list[dict]], matches_by_no: dict[int, dict]):
    """Return resolve(seed_label) -> lens_wc_team_id | None."""

    def is_complete(rows: list[dict] | None) -> bool:
        return bool(rows) and len(rows) >= 4 and all((r.get("played") or 0) >= 3 for r in rows)

    def team_for_rank(letter: str, rank: int):
        rows = by_group.get(letter.upper())
        if not is_complete(rows):
            return None
        return next((r["lens_wc_team_id"] for r in rows if r["rank_in_group"] == rank), None)

    # Thirds resolve only when every group is done AND the computed best-eight
    # set equals the set the allocation table was built for (else keep the label).
    thirds_ok = False
    if len(by_group) >= 12 and all(is_complete(v) for v in by_group.values()):
        thirds = [
            (letter, next((r for r in rows if r["rank_in_group"] == 3), None))
            for letter, rows in by_group.items()
        ]
        thirds = [(l, t) for l, t in thirds if t]
        top8 = sorted(thirds, key=lambda x: (-x[1]["points"], -x[1]["gd"], -x[1]["gf"]))[:8]
        thirds_ok = sorted(l.upper() for l, _ in top8) == ALLOCATION_THIRDS

    def winner_loser(n: int, want_winner: bool):
        m = matches_by_no.get(n)
        if not m or not m.get("home_team_id") or not m.get("away_team_id"):
            return None
        hs, a_s = m.get("home_score"), m.get("away_score")
        if hs is None or a_s is None:
            return None
        if hs == a_s:
            # Level after 90' -> decided in extra time, or on penalties if ET was
            # ALSO level. Prefer extra_time_score (played out first); fall back to
            # penalty_shootout. Both come from the raw BSD layer (joined onto `m`
            # below wc_matches itself only carries the regulation score). Real
            # cases: Belgium 2-2 Senegal won 1-0 in ET (no pens); Germany 1-1
            # Paraguay won 4-3 on pens (ET also level).
            et = m.get("extra_time_score") or {}
            et_h, et_a = et.get("home"), et.get("away")
            if et_h is not None and et_a is not None and et_h != et_a:
                home_wins = et_h > et_a
            else:
                pens = m.get("penalty_shootout") or {}
                p_h, p_a = pens.get("home"), pens.get("away")
                if p_h is not None and p_a is not None and p_h != p_a:
                    home_wins = p_h > p_a
                else:
                    log.warning(
                        f"  match {n} level {hs}-{a_s}: no decisive ET/penalty data "
                        f"yet — feeder left unresolved"
                    )
                    return None
        else:
            home_wins = hs > a_s
        if want_winner:
            return m["home_team_id"] if home_wins else m["away_team_id"]
        return m["away_team_id"] if home_wins else m["home_team_id"]

    def resolve(label: str | None):
        if not label:
            return None
        s = label.strip()
        mg = _GROUP_RE.match(s)
        if mg:
            return team_for_rank(mg.group(2), 1 if mg.group(1).lower() == "winner" else 2)
        mm = _MATCH_RE.match(s)
        if mm:
            return winner_loser(int(mm.group(2)), mm.group(1).lower() == "winner")
        if thirds_ok and _THIRD_RE.match(s):
            grp = THIRD_PLACE_ALLOCATION.get(s)
            if grp:
                return team_for_rank(grp, 3)
        return None

    return resolve


def resolve_knockout_teams(dry_run: bool = False) -> int:
    """Fill NULL home/away team ids on knockout matches. Returns rows changed."""
    by_group = _load_group_standings()
    matches = (
        supabase.table("wc_matches")
        .select(
            "match_no,stage,home_team_id,away_team_id,home_slot_label,away_slot_label,"
            "home_score,away_score,bsd_event_id"
        )
        .neq("stage", "Group stage")
        .order("match_no")
        .execute()
        .data
        or []
    )

    # Extra-time / penalty-shootout sub-scores live in the raw BSD layer, not on
    # wc_matches itself — needed by winner_loser() to decide a match that's level
    # after 90'. Joined here by bsd_event_id rather than duplicated onto wc_matches.
    event_ids = [m["bsd_event_id"] for m in matches if m.get("bsd_event_id")]
    raw_by_event: dict[int, dict] = {}
    if event_ids:
        raw = (
            supabase.table("wc_raw_bsd_matches")
            .select("bsd_event_id,extra_time_score,penalty_shootout")
            .in_("bsd_event_id", event_ids)
            .execute()
            .data
            or []
        )
        raw_by_event = {r["bsd_event_id"]: r for r in raw}
    for m in matches:
        raw = raw_by_event.get(m.get("bsd_event_id")) or {}
        m["extra_time_score"] = raw.get("extra_time_score")
        m["penalty_shootout"] = raw.get("penalty_shootout")

    matches_by_no = {m["match_no"]: m for m in matches}
    resolve = _build_resolver(by_group, matches_by_no)

    filled = 0
    for m in matches:  # match_no order → earlier rounds fill before later feeders read them
        upd: dict = {}
        if not m.get("home_team_id"):
            t = resolve(m.get("home_slot_label"))
            if t:
                upd["home_team_id"] = t
        if not m.get("away_team_id"):
            t = resolve(m.get("away_slot_label"))
            if t:
                upd["away_team_id"] = t
        if not upd:
            continue
        filled += 1
        # keep the in-memory view current so a same-run feeder can read it
        m.update(upd)
        if dry_run:
            log.info(
                f"  [dry] match_no {m['match_no']:>3} {m['stage']}: {upd}  "
                f"(slots: {m.get('home_slot_label')} / {m.get('away_slot_label')})"
            )
        else:
            supabase.table("wc_matches").update(upd).eq("match_no", m["match_no"]).execute()

    log.info(f"  knockout teams: {'would fill' if dry_run else 'filled'} {filled} match row(s)")
    return filled


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="Resolve WC knockout teams into wc_matches")
    ap.add_argument("--dry-run", action="store_true", help="Preview, no writes")
    args = ap.parse_args()
    resolve_knockout_teams(dry_run=args.dry_run)
