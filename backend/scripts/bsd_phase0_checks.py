"""
BSD shots fallback — Phase 0 checks
====================================
Answers the eight questions in docs/BSD_SHOTS_FALLBACK_PLAN.md section 4
before any fallback code is written. Read-only: it makes BSD GET requests
and Supabase SELECTs, and writes nothing to the database.

Output: a JSON report (default `bsd_phase0_report.json` in the current
directory) plus a printed summary. No credentials are printed or written.

Usage (from backend/)
---------------------
    # All checks, both leagues. Expect 40-60 BSD requests; BSD's cold
    # /stats/ calls can take 25-45s each, so allow up to ~15 minutes.
    python -m scripts.bsd_phase0_checks

    # League ids are auto-detected from `leagues/`. If detection is
    # ambiguous the report lists the candidates; re-run with them pinned:
    python -m scripts.bsd_phase0_checks --league-id EPL=1 --league-id LALIGA=3

    # Check 0.7 (access from CI): one request, exit 0 on success, 1 on
    # failure. Meant to be run as a step inside the club workflow.
    python -m scripts.bsd_phase0_checks --ping

What each check means is in the plan; the report's `answers` block is what
gets copied into backend/CLAUDE.md and into migration 0156.

The BSD client and Supabase client are imported inside `main()` on purpose:
the pure helpers below can then be imported (and tested) without loading
settings or touching the network.
"""

from __future__ import annotations

import argparse
import difflib
import json
import statistics
import sys
import unicodedata
from datetime import date, datetime, timedelta, timezone
from typing import Any

# Window used for the "shared match" comparisons (0.4-0.6): matches both
# providers covered. Understat's last match is 25 Oct 2026 (plan, section 1).
SHARED_FROM = "2026-08-01"
SHARED_TO = "2026-10-25"
# Window for "does BSD have the matches we are missing" (0.2, 0.3, 0.8).
GAP_FROM = "2026-10-25"

COMPETITION_HINTS = {
    # code: (name fragments to look for, country)
    "EPL": (("premier league",), "england"),
    "LALIGA": (("laliga", "la liga", "primera division"), "spain"),
}

_STOP_TOKENS = {
    "fc", "cf", "afc", "cd", "rcd", "ud", "sd", "ca", "sc", "rc", "club",
    "de", "the", "real club", "deportivo",
}


# ─── PURE HELPERS ────────────────────────────────────────────────────

def normalise_team(name: str | None) -> str:
    """Lower-case, strip accents and club-form tokens ("FC", "CF", ...)."""
    if not name:
        return ""
    s = unicodedata.normalize("NFKD", name)
    s = "".join(ch for ch in s if not unicodedata.combining(ch)).lower()
    s = s.replace("&", " and ").replace(".", " ").replace("-", " ")
    tokens = [t for t in s.split() if t not in _STOP_TOKENS]
    return " ".join(tokens)


def team_similarity(a: str | None, b: str | None) -> float:
    """1.0 when one normalised name contains the other ("Wolves" vs
    "Wolverhampton Wanderers" is the case this does NOT catch — the report
    lists every pairing with its score so those can be eyeballed)."""
    na, nb = normalise_team(a), normalise_team(b)
    if not na or not nb:
        return 0.0
    if na in nb or nb in na:
        return 1.0
    return difflib.SequenceMatcher(None, na, nb).ratio()


def pair_matches(us_matches: list[dict], bsd_events: list[dict],
                 min_score: float = 0.6) -> list[dict]:
    """Pair Understat matches with BSD events: kick-off dates at most one
    day apart, and the weaker of the two team-name similarities at least
    `min_score`. Greedy on best score; each side is used once."""
    candidates = []
    for um in us_matches:
        ud = _to_date(um.get("match_date_us"))
        if ud is None:
            continue
        for ev in bsd_events:
            ed = _to_date(ev.get("event_date"))
            if ed is None or abs((ed - ud).days) > 1:
                continue
            score = min(team_similarity(um.get("home_team_us"), ev.get("home_team")),
                        team_similarity(um.get("away_team_us"), ev.get("away_team")))
            if score >= min_score:
                candidates.append((score, um, ev))
    candidates.sort(key=lambda c: c[0], reverse=True)
    used_us, used_bsd, pairs = set(), set(), []
    for score, um, ev in candidates:
        if um["match_id_us"] in used_us or ev["id"] in used_bsd:
            continue
        used_us.add(um["match_id_us"])
        used_bsd.add(ev["id"])
        pairs.append({"score": round(score, 3), "us": um, "bsd": ev})
    return pairs


def _to_date(v: Any) -> date | None:
    if not v:
        return None
    try:
        return date.fromisoformat(str(v)[:10])
    except ValueError:
        return None


def _num(v: Any) -> float | None:
    try:
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


def bsd_shooter_id(s: dict) -> Any:
    """Same precedence as wc/scrapers/bsd.py::_shot_row."""
    return s.get("player_id") or s.get("pid")


def in_play(shotmap: list[dict]) -> list[dict]:
    return [s for s in shotmap if s.get("sit") != "shootout"]


def match_goals(us_shots: list[dict], bsd_shots: list[dict],
                max_minute_gap: int = 2) -> list[dict]:
    """Pair every Understat goal with a BSD goal. Ordinary goals must be on
    the same side; own goals are paired on minute alone, because which side
    each provider puts an own goal on is exactly what check 0.5 asks."""
    us_goals = [s for s in us_shots if s.get("result") in ("Goal", "OwnGoal")]
    bsd_goals = [s for s in bsd_shots if s.get("type") == "goal"]
    used: set[int] = set()
    out = []
    for g in sorted(us_goals, key=lambda s: s.get("minute") or 0):
        own = g.get("result") == "OwnGoal"
        best, best_gap = None, None
        for i, b in enumerate(bsd_goals):
            if i in used:
                continue
            if (b.get("gtype") == "own") != own:
                continue
            if not own and (g.get("side") == "h") != bool(b.get("home")):
                continue
            gap = abs((g.get("minute") or 0) - (b.get("min") or 0))
            if gap <= max_minute_gap and (best_gap is None or gap < best_gap):
                best, best_gap = i, gap
        if best is not None:
            used.add(best)
            out.append({"us": g, "bsd": bsd_goals[best], "own_goal": own})
    return out


def orientation_errors(goal_pairs: list[dict]) -> dict:
    """Mean absolute error of the BSD -> Understat coordinate conversion,
    for x and for both candidate y rules (check 0.4). Own goals are left out:
    their position is from the other team's attack."""
    ex, ey_direct, ey_mirror = [], [], []
    for p in goal_pairs:
        if p["own_goal"]:
            continue
        pos = p["bsd"].get("pos") or {}
        px, py = _num(pos.get("x")), _num(pos.get("y"))
        ux, uy = _num(p["us"].get("x")), _num(p["us"].get("y"))
        if None in (px, py, ux, uy):
            continue
        ex.append(abs(ux - (1 - px / 100)))
        ey_direct.append(abs(uy - py / 100))
        ey_mirror.append(abs(uy - (1 - py / 100)))
    if not ex:
        return {"goals_compared": 0}
    mean = statistics.fmean
    res = {
        "goals_compared": len(ex),
        "x_mae_1_minus_pos_x": round(mean(ex), 4),
        "y_mae_pos_y": round(mean(ey_direct), 4),
        "y_mae_1_minus_pos_y": round(mean(ey_mirror), 4),
    }
    res["y_rule"] = ("pos_y / 100" if res["y_mae_pos_y"] <= res["y_mae_1_minus_pos_y"]
                     else "1 - pos_y / 100")
    return res


def own_goal_side_rule(shots_side: list[tuple[bool, bool]],
                       home_score: int | None, away_score: int | None) -> str | None:
    """Decide what a provider's side flag means for an own goal.

    `shots_side` is one (is_home, is_own_goal) tuple per GOAL. Returns
    "beneficiary" if the flag names the team the goal counts for,
    "conceder" if it names the team whose player put it in, None when the
    match has no own goal or neither rule reproduces the score.
    """
    if home_score is None or away_score is None:
        return None
    if not any(own for _, own in shots_side):
        return None
    reg_h = sum(1 for h, own in shots_side if h and not own)
    reg_a = sum(1 for h, own in shots_side if not h and not own)
    og_h = sum(1 for h, own in shots_side if h and own)
    og_a = sum(1 for h, own in shots_side if not h and own)
    if (reg_h + og_h, reg_a + og_a) == (home_score, away_score):
        return "beneficiary"
    if (reg_h + og_a, reg_a + og_h) == (home_score, away_score):
        return "conceder"
    return None


def minute_convention(goal_pairs: list[dict]) -> dict:
    """For stoppage-time goals: does Understat's minute equal BSD `min`
    or `min + added`?"""
    rows = []
    for p in goal_pairs:
        added = p["bsd"].get("added")
        if added:
            rows.append((p["us"].get("minute"), p["bsd"].get("min"), added))
    plain = sum(1 for u, m, a in rows if u == m)
    summed = sum(1 for u, m, a in rows if u == (m or 0) + (a or 0))
    rule = None
    if rows:
        rule = "minute" if plain >= summed else "minute + added_time"
    return {"stoppage_goals": len(rows), "equal_min": plain,
            "equal_min_plus_added": summed, "rule": rule,
            "examples": [{"us": u, "bsd_min": m, "bsd_added": a} for u, m, a in rows[:5]]}


def team_xg(us_shots: list[dict], bsd_shots: list[dict]) -> dict:
    def s(xs):
        return round(sum(_num(x) or 0.0 for x in xs), 3)
    return {
        "us_home": s(x.get("xg") for x in us_shots if x.get("side") == "h"),
        "us_away": s(x.get("xg") for x in us_shots if x.get("side") == "a"),
        "bsd_home": s(x.get("xg") for x in bsd_shots if x.get("home")),
        "bsd_away": s(x.get("xg") for x in bsd_shots if not x.get("home")),
        "us_shots": len(us_shots),
        "bsd_shots": len(bsd_shots),
    }


def summarise_xg(per_match: list[dict]) -> dict:
    diffs = []
    for m in per_match:
        diffs.append(m["bsd_home"] - m["us_home"])
        diffs.append(m["bsd_away"] - m["us_away"])
    if not diffs:
        return {"team_matches": 0}
    return {
        "team_matches": len(diffs),
        "mean_abs_diff": round(statistics.fmean(abs(d) for d in diffs), 3),
        "mean_signed_diff_bsd_minus_us": round(statistics.fmean(diffs), 3),
        "max_abs_diff": round(max(abs(d) for d in diffs), 3),
    }


def pick_league(leagues: list[dict], code: str) -> tuple[int | None, list[dict]]:
    """Candidates for one competition, and the id if exactly one fits."""
    names, country = COMPETITION_HINTS[code]
    cands = []
    for lg in leagues:
        nm = normalise_team(str(lg.get("name", "")))
        ctry = normalise_team(str(lg.get("country") or lg.get("country_name") or ""))
        if any(n in nm for n in names) and (not ctry or country in ctry):
            cands.append({"id": lg.get("id"), "name": lg.get("name"),
                          "country": lg.get("country") or lg.get("country_name")})
    # "Premier League" also matches e.g. Russian/Ukrainian leagues without a
    # country, so keep only country-confirmed ones when any exist.
    confirmed = [c for c in cands if c["country"] and country in normalise_team(str(c["country"]))]
    pool = confirmed or cands
    return (pool[0]["id"] if len(pool) == 1 else None), cands


def vocab(shotmaps: list[list[dict]]) -> dict:
    """Distinct values BSD sent, to check the view's mapping tables."""
    fields = {"type": set(), "gtype": set(), "sit": set(), "body": set()}
    for sm in shotmaps:
        for s in sm:
            for f in fields:
                fields[f].add(s.get(f))
    return {f: sorted(str(v) for v in vals) for f, vals in fields.items()}


# ─── NETWORK / DB (imported lazily in main) ──────────────────────────

class Probe:
    def __init__(self) -> None:
        from scrapers.bsd import _get, BSDError  # noqa: PLC0415
        from db.client import supabase  # noqa: PLC0415
        self._get = _get
        self.BSDError = BSDError
        self.db = supabase
        self.requests = 0

    def get(self, path: str, params: dict | None = None) -> Any:
        self.requests += 1
        return self._get(path, params=params)

    def list_all(self, path: str, params: dict | None = None, max_pages: int = 20) -> list[dict]:
        """Drain an endpoint that may be paginated (`results`/`next`) or may
        return a bare list."""
        p = dict(params or {})
        p.setdefault("limit", 200)
        p.setdefault("offset", 0)
        out: list[dict] = []
        for _ in range(max_pages):
            data = self.get(path, p)
            if isinstance(data, list):
                return out + data
            out.extend(data.get("results", []))
            if not data.get("next"):
                break
            p["offset"] += p["limit"]
        return out

    def events(self, league_id: int, date_from: str, date_to: str) -> list[dict]:
        evs = self.list_all("events/", {"league_id": league_id,
                                        "date_from": date_from, "date_to": date_to})
        lo, hi = _to_date(date_from), _to_date(date_to)
        return [e for e in evs
                if (d := _to_date(e.get("event_date"))) and lo <= d <= hi]

    def us_matches(self, code: str, date_from: str, date_to: str) -> list[dict]:
        res = (self.db.table("raw_understat_matches")
               .select("match_id_us,home_team_us,away_team_us,home_goals_us,"
                       "away_goals_us,match_date_us")
               .eq("competition_code", code)
               .gte("match_date_us", date_from)
               .lte("match_date_us", date_to)
               .execute())
        return res.data or []

    def us_own_goal_match_ids(self, match_ids: list[str]) -> set[str]:
        found: set[str] = set()
        for i in range(0, len(match_ids), 100):
            res = (self.db.table("raw_understat_shots_players")
                   .select("match_id_us")
                   .eq("result", "OwnGoal")
                   .in_("match_id_us", match_ids[i:i + 100])
                   .execute())
            found.update(r["match_id_us"] for r in res.data or [])
        return found

    def us_shots(self, match_id_us: str) -> list[dict]:
        res = (self.db.table("raw_understat_shots_players")
               .select("minute,x,y,xg,result,side,situation,shot_type,player_id_us")
               .eq("match_id_us", match_id_us)
               .execute())
        return res.data or []


def _is_finished(ev: dict) -> bool:
    st = str(ev.get("status") or "").lower()
    return st in ("finished", "ft", "ended", "complete", "completed") or (
        ev.get("home_score") is not None and st not in ("notstarted", "scheduled", "inprogress", "live"))


def check_gap_matches(p: Probe, league_id: int, today: str, n: int = 2) -> dict:
    """0.2, 0.3, 0.8 on the most recent finished events since Understat stopped."""
    evs = [e for e in p.events(league_id, GAP_FROM, today) if _is_finished(e)]
    evs.sort(key=lambda e: str(e.get("event_date")), reverse=True)
    out: dict[str, Any] = {"finished_events_since_gap": len(evs),
                           "statuses_seen": sorted({str(e.get("status")) for e in evs}),
                           "events": []}
    for ev in evs[:n]:
        item: dict[str, Any] = {"bsd_event_id": ev["id"],
                                "match": f"{ev.get('home_team')} v {ev.get('away_team')}",
                                "date": str(ev.get("event_date"))[:10],
                                "score": [ev.get("home_score"), ev.get("away_score")]}
        stats = p.get(f"events/{ev['id']}/stats/") or {}
        sm = stats.get("shotmap") or []
        item["stats_top_level_keys"] = sorted(stats.keys()) if isinstance(stats, dict) else None
        item["shotmap_len"] = len(sm)
        item["shot_keys"] = sorted(sm[0].keys()) if sm else []
        item["shots_with_player_id"] = sum(1 for s in sm if s.get("player_id") is not None)
        item["shots_with_pid"] = sum(1 for s in sm if s.get("pid") is not None)
        item["goals_in_shotmap"] = sum(1 for s in sm if s.get("type") == "goal")

        lu = p.get(f"events/{ev['id']}/lineups/") or {}
        home = (lu.get("home") or {}) if isinstance(lu, dict) else {}
        players = (home.get("players") or []) + (home.get("substitutes") or [])
        away = (lu.get("away") or {}) if isinstance(lu, dict) else {}
        players_all = players + (away.get("players") or []) + (away.get("substitutes") or [])
        item["lineup_top_level_keys"] = sorted(lu.keys()) if isinstance(lu, dict) else None
        item["lineup_player_keys"] = sorted(players[0].keys()) if players else []
        api_ids = {str(x.get("api_id") or x.get("upstream_id")) for x in players_all
                   if (x.get("api_id") or x.get("upstream_id")) is not None}
        shooter_ids = {str(bsd_shooter_id(s)) for s in sm if bsd_shooter_id(s) is not None}
        item["lineup_players"] = len(players_all)
        item["lineup_players_with_name"] = sum(1 for x in players_all if x.get("name"))
        item["lineup_players_with_both_ids"] = sum(
            1 for x in players_all
            if (x.get("player_id") or x.get("id")) and (x.get("api_id") or x.get("upstream_id")))
        item["shooters_found_in_lineup_api_ids"] = f"{len(shooter_ids & api_ids)}/{len(shooter_ids)}"
        item["_shotmap"] = sm
        out["events"].append(item)

    # Date of birth for resolver 7.3: one squad call.
    if evs and evs[0].get("home_team_id"):
        sq = p.get(f"teams/{evs[0]['home_team_id']}/squad/") or {}
        sp = sq.get("players", []) if isinstance(sq, dict) else sq
        out["squad_players"] = len(sp)
        out["squad_players_with_dob"] = sum(1 for x in sp if x.get("date_of_birth"))
        out["squad_player_keys"] = sorted(sp[0].keys()) if sp else []
    return out


def check_shared(p: Probe, code: str, league_id: int, n: int) -> dict:
    """0.4, 0.5, 0.6 on up to `n` matches both providers have."""
    us = p.us_matches(code, SHARED_FROM, SHARED_TO)
    evs = [e for e in p.events(league_id, SHARED_FROM, SHARED_TO) if _is_finished(e)]
    pairs = pair_matches(us, evs)
    # Own goals are rare and check 0.5 needs some: matches with one go first,
    # then the most recent.
    og_ids = p.us_own_goal_match_ids([m["match_id_us"] for m in us])
    pairs.sort(key=lambda x: (x["us"]["match_id_us"] in og_ids,
                              str(x["us"].get("match_date_us"))), reverse=True)

    out: dict[str, Any] = {"understat_matches_in_window": len(us),
                           "bsd_events_in_window": len(evs),
                           "pairs_found": len(pairs),
                           "matches": []}
    all_goal_pairs, per_match_xg, og_rules_us, og_rules_bsd, shotmaps = [], [], [], [], []
    checked = 0
    for pr in pairs:
        if checked >= n:
            break
        um, ev = pr["us"], pr["bsd"]
        us_shots = p.us_shots(um["match_id_us"])
        if not us_shots:
            continue
        stats = p.get(f"events/{ev['id']}/stats/") or {}
        sm = in_play(stats.get("shotmap") or [])
        if not sm:
            out["matches"].append({"match_id_us": um["match_id_us"], "bsd_event_id": ev["id"],
                                   "note": "BSD shotmap empty"})
            continue
        checked += 1
        shotmaps.append(sm)
        gp = match_goals(us_shots, sm)
        all_goal_pairs.extend(gp)
        xg = team_xg(us_shots, sm)
        per_match_xg.append(xg)

        us_rule = own_goal_side_rule(
            [(s.get("side") == "h", s.get("result") == "OwnGoal")
             for s in us_shots if s.get("result") in ("Goal", "OwnGoal")],
            um.get("home_goals_us"), um.get("away_goals_us"))
        bsd_rule = own_goal_side_rule(
            [(bool(s.get("home")), s.get("gtype") == "own") for s in sm if s.get("type") == "goal"],
            ev.get("home_score"), ev.get("away_score"))
        if us_rule:
            og_rules_us.append(us_rule)
        if bsd_rule:
            og_rules_bsd.append(bsd_rule)

        out["matches"].append({
            "match_id_us": um["match_id_us"], "bsd_event_id": ev["id"],
            "pair_score": pr["score"], "date": str(um.get("match_date_us")),
            "understat": f"{um.get('home_team_us')} {um.get('home_goals_us')}-"
                         f"{um.get('away_goals_us')} {um.get('away_team_us')}",
            "bsd": f"{ev.get('home_team')} {ev.get('home_score')}-"
                   f"{ev.get('away_score')} {ev.get('away_team')}",
            "xg": xg,
            "goals_us": sum(1 for s in us_shots if s.get("result") in ("Goal", "OwnGoal")),
            "goals_bsd": sum(1 for s in sm if s.get("type") == "goal"),
            "goals_paired": len(gp),
            "own_goals_us": sum(1 for s in us_shots if s.get("result") == "OwnGoal"),
            "own_goals_bsd": sum(1 for s in sm if s.get("gtype") == "own"),
            "own_goal_rule_us": us_rule, "own_goal_rule_bsd": bsd_rule,
        })

    # Nothing paired usually means a team-name convention the matcher misses;
    # show a sample of each side so the cause is visible in the report.
    if not pairs:
        out["unpaired_preview"] = {
            "understat_sample": [f"{m['home_team_us']} v {m['away_team_us']} {m['match_date_us']}"
                                 for m in us[:8]],
            "bsd_sample": [f"{e.get('home_team')} v {e.get('away_team')} {str(e.get('event_date'))[:10]}"
                           for e in evs[:8]],
        }
    out["orientation"] = orientation_errors(all_goal_pairs)
    out["minutes"] = minute_convention(all_goal_pairs)
    out["xg"] = summarise_xg(per_match_xg)
    out["own_goal_rule_us_votes"] = og_rules_us
    out["own_goal_rule_bsd_votes"] = og_rules_bsd
    out["_shotmaps"] = shotmaps
    return out


def _majority(votes: list[str]) -> str | None:
    if not votes:
        return None
    best = max(set(votes), key=votes.count)
    return best if votes.count(best) == len(votes) else f"MIXED {votes}"


def ping() -> int:
    try:
        p = Probe()
        p.get("leagues/", {"limit": 1})
    except Exception as e:  # noqa: BLE001 — report any failure as "no access"
        print(f"BSD ping FAILED: {type(e).__name__}: {e}")
        return 1
    print("BSD ping OK")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--ping", action="store_true", help="check 0.7 only")
    ap.add_argument("--league-id", action="append", default=[], metavar="CODE=ID",
                    help="pin a BSD league id, e.g. EPL=1 (repeatable)")
    ap.add_argument("--shared", type=int, default=10,
                    help="shared matches per league for 0.4-0.6 (default 10)")
    ap.add_argument("--out", default="bsd_phase0_report.json")
    args = ap.parse_args()

    if args.ping:
        return ping()

    pinned = {}
    for item in args.league_id:
        code, _, lid = item.partition("=")
        pinned[code.upper()] = int(lid)

    p = Probe()
    today = datetime.now(timezone.utc).date().isoformat()
    report: dict[str, Any] = {"generated_at": datetime.now(timezone.utc).isoformat(),
                              "checks": {}, "answers": {}}

    # 0.1
    leagues = p.list_all("leagues/")
    league_ids: dict[str, int | None] = {}
    report["checks"]["0.1_leagues"] = {}
    for code in COMPETITION_HINTS:
        lid, cands = pick_league(leagues, code)
        lid = pinned.get(code, lid)
        league_ids[code] = lid
        report["checks"]["0.1_leagues"][code] = {"chosen": lid, "candidates": cands}
    report["answers"]["league_ids"] = league_ids

    all_maps: list[list[dict]] = []
    for code, lid in league_ids.items():
        if lid is None:
            print(f"[{code}] league id not determined — see candidates; re-run with --league-id {code}=<id>")
            continue
        print(f"[{code}] BSD league {lid}: checking matches since {GAP_FROM} ...")
        gap = check_gap_matches(p, lid, today)
        for e in gap["events"]:
            all_maps.append(e.pop("_shotmap"))
        report["checks"].setdefault("0.2_0.3_0.8_gap_matches", {})[code] = gap

        print(f"[{code}] comparing up to {args.shared} shared matches ({SHARED_FROM}..{SHARED_TO}) ...")
        shared = check_shared(p, code, lid, args.shared)
        all_maps.extend(shared.pop("_shotmaps"))
        report["checks"].setdefault("0.4_0.5_0.6_shared", {})[code] = shared

    # Pool the shared-match evidence across both leagues for the answers.
    shared_all = report["checks"].get("0.4_0.5_0.6_shared", {})
    gaps_all = report["checks"].get("0.2_0.3_0.8_gap_matches", {})
    report["checks"]["bsd_vocabulary"] = vocab(all_maps)
    report["answers"].update({
        "shotmap_present_since_gap": {c: [e["shotmap_len"] for e in g["events"]]
                                      for c, g in gaps_all.items()},
        "shooter_field": {c: [{"player_id": e["shots_with_player_id"], "pid": e["shots_with_pid"]}
                              for e in g["events"]] for c, g in gaps_all.items()},
        "y_rule": {c: s["orientation"].get("y_rule") for c, s in shared_all.items()},
        "orientation_detail": {c: s["orientation"] for c, s in shared_all.items()},
        "minute_rule": {c: s["minutes"].get("rule") for c, s in shared_all.items()},
        "own_goal_side_understat": _majority(
            [v for s in shared_all.values() for v in s["own_goal_rule_us_votes"]]),
        "own_goal_side_bsd": _majority(
            [v for s in shared_all.values() for v in s["own_goal_rule_bsd_votes"]]),
        "xg_difference": {c: s["xg"] for c, s in shared_all.items()},
        "lineups_have_names_and_both_ids": {
            c: [f"{e['lineup_players_with_both_ids']}/{e['lineup_players']}" for e in g["events"]]
            for c, g in gaps_all.items()},
        "ci_access": "not checked here — run `--ping` inside the club workflow (check 0.7)",
    })
    report["bsd_requests"] = p.requests

    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, default=str)

    print("\n=== Phase 0 answers ===")
    print(json.dumps(report["answers"], indent=2, default=str))
    print(f"\nFull report: {args.out}  ({p.requests} BSD requests)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
