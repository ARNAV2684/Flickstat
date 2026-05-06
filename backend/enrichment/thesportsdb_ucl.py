"""
Lens Data Platform — TheSportsDB Enrichment for UCL 2025/26
============================================================
Asymmetric, season-archival enrichment for the three non-PL UCL
clubs (Bayern Munich, Paris Saint-Germain, Atlético Madrid) and
their squads. Arsenal is intentionally skipped — its photos and
crest already live in the canonical PL pipeline.

Phase 1: Team Enrichment
  - For each row in `raw_bsd_teams` whose name does NOT contain
    "Arsenal", search TheSportsDB by name → match by name +
    country → download badge/logo → upload to bucket
    `ucl-photos-2025-26` → write URLs + colours back to row.

Phase 2: Player Photo Enrichment
  - For each row in `raw_bsd_players` whose `bsd_team_id` belongs
    to a non-Arsenal `raw_bsd_teams` row → search TheSportsDB by
    name → match by DOB exact + name agreement → download strThumb
    + strCutout → upload → write URLs back. (No cartoons for UCL
    by design — kept the schema small.)

Storage
-------
Single bucket `ucl-photos-2025-26` (created on first run if
absent). Layout:
  teams/{bsd_team_id}_badge.png
  teams/{bsd_team_id}_logo.png
  players/{bsd_player_id}_thumb.jpg
  players/{bsd_player_id}_cutout.png
End-of-season cleanup: delete the bucket.

Usage
-----
    python -m enrichment.thesportsdb_ucl                # Both phases
    python -m enrichment.thesportsdb_ucl --teams-only
    python -m enrichment.thesportsdb_ucl --players-only
    python -m enrichment.thesportsdb_ucl --dry-run
"""

import argparse
import time

from rapidfuzz import fuzz

from config.settings import TSDB_REQUEST_DELAY
from db.client import supabase
from enrichment.thesportsdb import (
    download_image,
    tsdb_search_player,
    tsdb_search_team,
    upload_to_storage,
)
from resolver.team_resolver import normalize_team
from utils.helpers import normalize_name
from utils.logger import get_logger

log = get_logger("enrichment.thesportsdb_ucl")


# ─── CONFIG ──────────────────────────────────────────────
UCL_BUCKET = "ucl-photos-2025-26"

# Country hints per UCL club to narrow TSDB matching. Keys are
# substrings that should appear in raw_bsd_teams.name.
TEAM_COUNTRY_HINT = {
    "Bayern":   "Germany",
    "Paris":    "France",
    "Atlético": "Spain",
    "Atletico": "Spain",   # accent-stripped fallback
}

# Manual search aliases when BSD's club name doesn't match TSDB's.
# TSDB stores PSG without the hyphen and Bayern under the English name.
# Tried in order; the first non-empty result set wins.
TEAM_NAME_ALIASES: dict[str, list[str]] = {
    "Paris Saint-Germain": ["Paris SG", "Paris Saint Germain", "PSG"],
    "FC Bayern München":   ["Bayern Munich", "Bayern"],
}

# Player matching thresholds
NAME_FUZZ_THRESHOLD = 88   # 0-100, rapidfuzz.token_set_ratio


# ─── BUCKET BOOTSTRAP ────────────────────────────────────

def ensure_bucket() -> None:
    """Create UCL_BUCKET if it doesn't exist. Idempotent."""
    try:
        supabase.storage.create_bucket(UCL_BUCKET, options={"public": True})
        log.info(f"  Created bucket: {UCL_BUCKET}")
    except Exception as e:
        # Already exists or insufficient permissions — fall through
        log.debug(f"  Bucket bootstrap: {e}")


# ─── DATA LOADING ────────────────────────────────────────

def load_teams_to_enrich() -> list[dict]:
    """raw_bsd_teams rows where badge_url IS NULL and name is not Arsenal."""
    res = (
        supabase.table("raw_bsd_teams")
        .select("bsd_team_id, name, country, badge_url, logo_url")
        .is_("badge_url", "null")
        .execute()
    )
    rows = res.data or []
    return [r for r in rows if "Arsenal" not in (r.get("name") or "")]


def load_players_to_enrich() -> list[dict]:
    """raw_bsd_players rows whose photo is missing AND whose club is not Arsenal."""
    # Get the set of bsd_team_ids that ARE Arsenal — those are excluded.
    res_teams = (
        supabase.table("raw_bsd_teams").select("bsd_team_id, name").execute()
    )
    arsenal_ids = {
        t["bsd_team_id"]
        for t in (res_teams.data or [])
        if "Arsenal" in (t.get("name") or "")
    }

    out: list[dict] = []
    offset = 0
    while True:
        res = (
            supabase.table("raw_bsd_players")
            .select(
                "bsd_player_id, bsd_team_id, name, short_name, "
                "date_of_birth, nationality, photo_url"
            )
            .is_("photo_url", "null")
            .range(offset, offset + 999)
            .execute()
        )
        if not res.data:
            break
        out.extend(res.data)
        if len(res.data) < 1000:
            break
        offset += 1000

    return [p for p in out if p.get("bsd_team_id") not in arsenal_ids]


# ─── PHASE 1: TEAMS ──────────────────────────────────────

def _country_hint_for(team_name: str) -> str | None:
    for key, country in TEAM_COUNTRY_HINT.items():
        if key in team_name:
            return country
    return None


def _match_team(
    team_name: str,
    results: list[dict],
    successful_query: str | None = None,
) -> dict | None:
    """Pick the best TSDB result. Match on normalised name + country hint.

    `successful_query` is the search string that actually produced the
    results (may differ from `team_name` when an alias was used). The
    matcher tries normalised-name agreement against both forms.
    """
    if not results:
        return None

    expect_country = _country_hint_for(team_name)
    accepted_norms = {normalize_team(team_name)}
    if successful_query:
        accepted_norms.add(normalize_team(successful_query))

    # Pass 1 — exact normalised name (against BSD name OR the alias used)
    #          + country agreement
    for r in results:
        if normalize_team(r.get("strTeam", "")) not in accepted_norms:
            continue
        if expect_country is None:
            return r
        if (r.get("strCountry") or "").lower() == expect_country.lower():
            return r

    # Pass 2 — name agreement only (loosen country)
    for r in results:
        if normalize_team(r.get("strTeam", "")) in accepted_norms:
            return r

    # Pass 3 — country agreement + fuzzy name (last resort).
    # Compare against whichever query produced the results to keep the
    # signal honest when an alias was used.
    if expect_country:
        compare_to = successful_query or team_name
        for r in results:
            if (r.get("strCountry") or "").lower() != expect_country.lower():
                continue
            if fuzz.token_set_ratio(compare_to, r.get("strTeam", "")) >= 85:
                return r

    return None


def enrich_teams(dry_run: bool = False) -> dict:
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 1: UCL Team Enrichment (TheSportsDB)")
    log.info("=" * 60)

    teams_todo = load_teams_to_enrich()
    log.info(f"  Need enrichment: {len(teams_todo)} clubs")

    stats = {"matched": 0, "failed": 0, "images_uploaded": 0}

    for team in teams_todo:
        name = team["name"]
        bsd_team_id = team["bsd_team_id"]
        log.info(f"  Searching: {name}...")

        if dry_run:
            stats["matched"] += 1
            continue

        # Build the list of search variations to try, in order:
        # 1) the BSD name as-is
        # 2) any explicit aliases for this club (TSDB stores PSG / Bayern
        #    under different names than BSD does)
        # 3) a generic prefix/suffix-stripped variant
        candidates: list[str] = [name]
        for key, aliases in TEAM_NAME_ALIASES.items():
            if key in name:
                candidates.extend(aliases)
                break
        stripped = (
            name.replace("FC ", "")
                .replace(" FC", "")
                .replace("AFC ", "")
                .replace("CF ", "")
                .replace(" CF", "")
                .strip()
        )
        if stripped not in candidates:
            candidates.append(stripped)

        results: list[dict] = []
        successful_query: str | None = None
        for q in candidates:
            log.info(f"    Searching with: '{q}'")
            results = tsdb_search_team(q)
            time.sleep(TSDB_REQUEST_DELAY)
            if results:
                successful_query = q
                break

        matched = _match_team(name, results, successful_query=successful_query)
        if not matched:
            log.warning(f"    No matching TSDB team for '{name}' (results={len(results)})")
            stats["failed"] += 1
            continue

        log.info(f"    Matched: {matched['strTeam']} (idTeam={matched['idTeam']})")

        # Download + upload badge
        badge_url = None
        badge_bytes = download_image(matched.get("strBadge"))
        if badge_bytes:
            badge_url = upload_to_storage(
                UCL_BUCKET,
                f"teams/{bsd_team_id}_badge.png",
                badge_bytes,
                "image/png",
            )
            if badge_url:
                stats["images_uploaded"] += 1

        # Download + upload logo
        logo_url = None
        logo_bytes = download_image(matched.get("strLogo"))
        if logo_bytes:
            logo_url = upload_to_storage(
                UCL_BUCKET,
                f"teams/{bsd_team_id}_logo.png",
                logo_bytes,
                "image/png",
            )
            if logo_url:
                stats["images_uploaded"] += 1

        # Persist URLs + colours back to the BSD raw row
        update = {}
        if badge_url:
            update["badge_url"] = badge_url
        if logo_url:
            update["logo_url"] = logo_url
        if matched.get("strColour1"):
            update["colour_primary"] = matched["strColour1"]
        if matched.get("strColour2"):
            update["colour_secondary"] = matched["strColour2"]
        if update:
            supabase.table("raw_bsd_teams").update(update).eq(
                "bsd_team_id", bsd_team_id
            ).execute()

        log.info(
            f"    Updated: badge={'Y' if badge_url else 'N'} "
            f"logo={'Y' if logo_url else 'N'} "
            f"colours={matched.get('strColour1','?')}/{matched.get('strColour2','?')}"
        )
        stats["matched"] += 1

    log.info("")
    log.info(
        f"  Phase 1 complete: {stats['matched']} matched, "
        f"{stats['failed']} failed, {stats['images_uploaded']} images uploaded"
    )
    return stats


# ─── PHASE 2: PLAYERS ────────────────────────────────────

def _match_player(
    name: str,
    short_name: str | None,
    dob: str | None,
    results: list[dict],
) -> dict | None:
    """Pick the best TSDB player. DOB-exact match wins; name fuzz fallback."""
    if not results:
        return None

    norm_ours = normalize_name(name)
    short_norm = normalize_name(short_name) if short_name else ""

    # Pass 1 — DOB exact + any name agreement (strongest signal)
    if dob:
        for r in results:
            if (r.get("dateBorn") or "") != dob:
                continue
            tsdb_name_norm = normalize_name(r.get("strPlayer", ""))
            if (
                tsdb_name_norm == norm_ours
                or (short_norm and tsdb_name_norm == short_norm)
                or fuzz.token_set_ratio(norm_ours, tsdb_name_norm) >= NAME_FUZZ_THRESHOLD
            ):
                return r

    # Pass 2 — name exact + nationality plausibly matches (when DOB missing)
    for r in results:
        tsdb_name_norm = normalize_name(r.get("strPlayer", ""))
        if tsdb_name_norm == norm_ours:
            return r

    # Pass 3 — fuzzy name (last resort, only when DOB missing on our side)
    if not dob:
        best = None
        best_score = 0
        for r in results:
            score = fuzz.token_set_ratio(
                norm_ours, normalize_name(r.get("strPlayer", ""))
            )
            if score > best_score and score >= NAME_FUZZ_THRESHOLD:
                best_score = score
                best = r
        if best is not None:
            return best

    return None


def enrich_players(dry_run: bool = False) -> dict:
    log.info("")
    log.info("=" * 60)
    log.info("PHASE 2: UCL Player Photo Enrichment (TheSportsDB)")
    log.info("=" * 60)

    players_todo = load_players_to_enrich()
    log.info(f"  Need enrichment: {len(players_todo)} players")

    stats = {"matched": 0, "failed": 0, "images_uploaded": 0}

    for player in players_todo:
        name = player["name"]
        short_name = player.get("short_name")
        dob = player.get("date_of_birth")
        bsd_player_id = player["bsd_player_id"]

        log.info(f"  Searching: {name} (dob={dob})")

        if dry_run:
            stats["matched"] += 1
            continue

        # Search by full name first; if zero results, fall back to short_name.
        results = tsdb_search_player(name)
        time.sleep(TSDB_REQUEST_DELAY)
        if not results and short_name and short_name != name:
            log.info(f"    Retrying with: '{short_name}'")
            results = tsdb_search_player(short_name)
            time.sleep(TSDB_REQUEST_DELAY)

        matched = _match_player(name, short_name, dob, results)
        if not matched:
            log.warning(f"    No TSDB match for '{name}'")
            stats["failed"] += 1
            continue

        tsdb_id = matched.get("idPlayer")
        log.info(
            f"    Matched: {matched.get('strPlayer')} "
            f"(idPlayer={tsdb_id}, team={matched.get('strTeam')})"
        )

        # Download + upload thumb
        thumb_url = None
        thumb_bytes = download_image(matched.get("strThumb"))
        if thumb_bytes:
            thumb_url = upload_to_storage(
                UCL_BUCKET,
                f"players/{bsd_player_id}_thumb.jpg",
                thumb_bytes,
                "image/jpeg",
            )
            if thumb_url:
                stats["images_uploaded"] += 1

        # Download + upload cutout
        cutout_url = None
        cutout_bytes = download_image(matched.get("strCutout"))
        if cutout_bytes:
            cutout_url = upload_to_storage(
                UCL_BUCKET,
                f"players/{bsd_player_id}_cutout.png",
                cutout_bytes,
                "image/png",
            )
            if cutout_url:
                stats["images_uploaded"] += 1

        update = {}
        if thumb_url:
            update["photo_url"] = thumb_url
        if cutout_url:
            update["cutout_url"] = cutout_url
        if update:
            supabase.table("raw_bsd_players").update(update).eq(
                "bsd_player_id", bsd_player_id
            ).execute()

        log.info(
            f"    Uploaded: thumb={'Y' if thumb_url else 'N'} "
            f"cutout={'Y' if cutout_url else 'N'}"
        )
        stats["matched"] += 1

    log.info("")
    log.info(
        f"  Phase 2 complete: {stats['matched']} matched, "
        f"{stats['failed']} failed, {stats['images_uploaded']} images uploaded"
    )
    return stats


# ─── CLI ─────────────────────────────────────────────────

def main() -> int:
    ap = argparse.ArgumentParser(description="UCL TheSportsDB enrichment (3 clubs)")
    ap.add_argument("--teams-only",   action="store_true", help="Run only Phase 1")
    ap.add_argument("--players-only", action="store_true", help="Run only Phase 2")
    ap.add_argument("--dry-run",      action="store_true", help="No writes — just log")
    args = ap.parse_args()

    if not args.dry_run:
        ensure_bucket()

    if args.players_only:
        enrich_players(dry_run=args.dry_run)
    elif args.teams_only:
        enrich_teams(dry_run=args.dry_run)
    else:
        enrich_teams(dry_run=args.dry_run)
        enrich_players(dry_run=args.dry_run)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
