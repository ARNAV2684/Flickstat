"""
One-off repair — player_external_ids.provider_team_name (Transfermarkt)
=======================================================================

Cleans up after the 2026-08-22 fabricated-transfer incident.

WHAT HAPPENED

raw_transfermarkt_players is a current-state snapshot: one row per player,
no history, and until migration 0051 no record of WHEN a row was true. The
player resolver compared each row's club against the club it had previously
recorded and called any difference a transfer.

For players still being scraped that works. For players who left, it does
not: their row is frozen at whatever the last scrape wrote, including a
club_id from before the TM-001 fix. Wolves were relegated, so the 2026/27
scrape never revisited them, and their rows kept club_id 762 — which under
the old hardcoded club list meant Wolves but genuinely belongs to Newcastle
United. Twenty-one Wolves players were recorded as having signed for
Newcastle. Bournemouth inherited Newcastle's leavers the same way, and Villa
inherited Palace's.

Genuine transfers happened in the same run (Bruno Guimarães to Arsenal,
Welbeck to Chelsea). Real and fabricated are not separable from the current
data, which is why this repair derives every label from scratch rather than
trying to undo individual writes.

HOW THE CORRECT LABEL IS DERIVED

  Player stamped (EPL, 2026)  → this season's discovered club list.
                                Verified pairings, so the club_id means what
                                it says.

  Anyone else                 → MARCH_LABELS below. Departed players' rows
                                were written by the pre-fix scraper, whose
                                club ids were wrong but whose LABELS were
                                right — it fetched squads by URL slug, and
                                Transfermarkt honours the slug over the id.
                                That is the same pair of cancelling errors
                                that hid TM-001, used here deliberately:
                                for a row that old, the label is the
                                trustworthy half.

RUN THE SQUAD RE-SCRAPE FIRST. Until every current player carries a 2026
stamp, this script would read active players as departed and revert their
genuine transfers to March clubs. It refuses to run in that state.

Usage:
    python -m scripts.repair_tm_team_labels              # dry run
    python -m scripts.repair_tm_team_labels --execute
"""

import argparse

from db.client import supabase
from utils.logger import get_logger

log = get_logger("repair_tm_team_labels")

COMPETITION = "EPL"
SEASON = 2026

# A full Premier League scrape yields ~600 squad players across 20 clubs.
# Well below that means the re-scrape hasn't run (or didn't finish), and
# every unstamped player would be misread as departed.
MIN_STAMPED = 450

# The pre-fix hardcoded club dict, recovered from git history
# (backend/resolver/resolver_players.py before it was deleted).
#
# Its IDS are wrong for eight clubs — that was TM-001. Its LABELS are right,
# which is exactly why the bug survived so long. For a player row written by
# that scraper, this dict answers "which squad page did this row come from?"
# and that is the club the player actually last played for.
#
# Do not reuse this for anything else. It is a historical artefact, correct
# only for rows written before the 2026/27 scrape.
MARCH_LABELS = {
    "11":   "Arsenal FC",
    "29":   "Everton FC",
    "31":   "Liverpool FC",
    "148":  "Tottenham Hotspur",
    "281":  "Manchester City",
    "289":  "Sunderland AFC",
    "379":  "West Ham United",
    "399":  "Leeds United",
    "405":  "Crystal Palace",
    "543":  "Burnley FC",
    "631":  "Chelsea FC",
    "703":  "Nottingham Forest",
    "762":  "Wolverhampton Wanderers",
    "873":  "Aston Villa",
    "931":  "AFC Bournemouth",
    "985":  "Manchester United",
    "989":  "Newcastle United",
    "1132": "Brentford FC",
    "1148": "Fulham FC",
    "1237": "Brighton & Hove Albion",
}


def paginate(table: str, select: str, **filters) -> list[dict]:
    rows, offset = [], 0
    while True:
        q = supabase.table(table).select(select)
        for k, v in filters.items():
            q = q.eq(k, v)
        res = q.range(offset, offset + 999).execute()
        if not res.data:
            break
        rows.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000
    return rows


def current_club_list() -> dict[str, str]:
    rows = paginate("raw_transfermarkt_teams", "club_id_tm, name_tm",
                    competition_code=COMPETITION, season_start_year=SEASON)
    return {str(r["club_id_tm"]): r["name_tm"] for r in rows}


def run(execute: bool = False) -> int:
    players = paginate(
        "raw_transfermarkt_players",
        "player_id_tm, name_tm, club_id_tm, "
        "last_seen_competition_code, last_seen_season_year",
    )
    stamped = [p for p in players
               if p.get("last_seen_competition_code") == COMPETITION
               and p.get("last_seen_season_year") == SEASON]

    log.info(f"{len(players)} TM player rows, {len(stamped)} stamped {COMPETITION} {SEASON}")

    if len(stamped) < MIN_STAMPED:
        log.error(
            f"Only {len(stamped)} players carry a {COMPETITION} {SEASON} stamp "
            f"(expected at least {MIN_STAMPED}).\n"
            f"  Run the squad scrape first:\n"
            f"    python -m scrapers.transfermarkt --competition {COMPETITION} "
            f"--season {SEASON} --squads-only\n"
            f"  Without it, active players would be treated as departed and "
            f"their real transfers reverted."
        )
        return 1

    clubs = current_club_list()
    log.info(f"Current club list: {len(clubs)} clubs")

    mappings = paginate("player_external_ids",
                        "id, external_id, provider_team_name, provider_player_name",
                        provider="transfermarkt")
    by_external = {str(m["external_id"]): m for m in mappings}

    fixes, unknown = [], []
    for p in players:
        pid = str(p["player_id_tm"])
        mapping = by_external.get(pid)
        if not mapping:
            continue

        is_current = (p.get("last_seen_competition_code") == COMPETITION
                      and p.get("last_seen_season_year") == SEASON)
        club_id = str(p.get("club_id_tm") or "")

        correct = (clubs.get(club_id) if is_current
                   else MARCH_LABELS.get(club_id))
        if not correct:
            unknown.append((p.get("name_tm"), club_id, is_current))
            continue

        if (mapping.get("provider_team_name") or "") != correct:
            fixes.append({
                "id": mapping["id"],
                "name": p.get("name_tm"),
                "was": mapping.get("provider_team_name"),
                "now": correct,
                "departed": not is_current,
            })

    log.info("=" * 60)
    log.info(f"  {len(fixes)} labels to correct "
             f"({sum(1 for f in fixes if f['departed'])} departed, "
             f"{sum(1 for f in fixes if not f['departed'])} current)")
    log.info("=" * 60)
    for f in sorted(fixes, key=lambda x: (not x["departed"], x["now"], x["name"] or "")):
        tag = "DEPARTED" if f["departed"] else "current "
        log.info(f"  [{tag}] {f['name']:<32} {f['was']} → {f['now']}")

    if unknown:
        log.warning(f"\n  {len(unknown)} players whose club id is in neither list "
                    f"— left untouched:")
        for name, club_id, is_current in unknown[:20]:
            log.warning(f"    {name} (club_id={club_id}, current={is_current})")

    if not execute:
        log.info(f"\nDry run. Pass --execute to apply {len(fixes)} corrections.")
        return 0

    for f in fixes:
        supabase.table("player_external_ids") \
            .update({"provider_team_name": f["now"]}) \
            .eq("id", f["id"]).execute()
    log.info(f"\nApplied {len(fixes)} corrections.")
    return 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--execute", action="store_true",
                        help="Apply the corrections (default: dry run)")
    args = parser.parse_args()
    raise SystemExit(run(execute=args.execute))
