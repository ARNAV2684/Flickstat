"""
Tests for find_match() — the identity matcher in resolver/resolver_players.py

These are regression tests for real wrong matches found in production, plus
the legitimate matches that must keep working so a fix for one does not
quietly break the other.

Run:  python -m pytest tests/test_resolver_name_matching.py -v
"""

import os

# find_match() is pure — it matches against the lists you hand it and never
# touches the database. Its module still builds the shared Supabase client at
# import time, which raises without credentials, so these placeholders let the
# test run on a clean checkout (and in CI) with no .env. create_client does
# not connect, and nothing here issues a request.
os.environ.setdefault("SUPABASE_URL", "http://localhost:54321")
os.environ.setdefault("SUPABASE_KEY", "test-key-not-used")

from utils.helpers import normalize_name  # noqa: E402
from resolver.resolver_players import find_match  # noqa: E402


def canonical(name, dob=None, pid=None):
    """A canonical_players row, shaped as load_canonical_players() returns it."""
    return {
        "lens_player_id": pid or f"id-{normalize_name(name).replace(' ', '-')}",
        "name": name,
        "normalized_name": normalize_name(name),
        "date_of_birth": dob,
    }


# ─── REGRESSION: substring matches that merged two different people ───
#
# Both of these were live in player_external_ids. The matcher accepted them
# through a plain string-containment fallback that ignored word boundaries,
# so a shared run of letters was enough:
#
#   "isco"  is inside "alberto risco"
#   "rodri" is inside "javier rodriguez"
#
# The consequence was not a cosmetic mislabel. Alberto Risco and Javier
# Rodriguez lost their canonical records entirely — their provider ids were
# absorbed into someone else's row, so they rendered as "Unknown" wherever a
# name was needed — and Isco and Rodri picked up a stranger's stats.

def test_risco_is_not_isco():
    """Alberto Risco (Getafe) must not resolve to Isco (Real Betis)."""
    players = [canonical("Isco"), canonical("Bruno Fernandes")]
    pid, method = find_match("Alberto Risco", None, "Getafe", players, {})
    assert pid is None, f"matched Isco via {method}"


def test_javier_rodriguez_is_not_rodri():
    """Javier Rodriguez must not resolve to Rodri."""
    players = [canonical("Rodri"), canonical("Bruno Fernandes")]
    pid, method = find_match("Javier Rodriguez", None, "Barcelona", players, {})
    assert pid is None, f"matched Rodri via {method}"


def test_accented_javier_rodriguez_is_not_rodri():
    """Same, from a provider that sends accents."""
    players = [canonical("Rodri")]
    pid, method = find_match("Javier Rodríguez", None, "Barcelona", players, {})
    assert pid is None, f"matched Rodri via {method}"


def test_substring_inside_a_single_token_is_not_a_match():
    """The general shape of the bug: a name is not a substring search."""
    players = [canonical("Ander")]
    # "ander" sits inside "santander" — letters, not words.
    pid, _ = find_match("Jose Santander", None, "Racing", players, {})
    assert pid is None


# ─── One shared token is not enough on its own ───

def test_single_shared_token_needs_a_birthdate():
    """
    "Rodri" is a subset of "Rodri Sanchez" by whole tokens, so containment is
    not what saves us here — but one shared given name is a coin flip between
    two players, and without a DOB there is nothing else to go on.
    """
    players = [canonical("Rodri")]
    pid, _ = find_match("Rodri Sanchez", None, "Girona", players, {})
    assert pid is None


def test_single_shared_token_is_accepted_with_a_matching_birthdate():
    """A birthdate settles it, so the same pair matches when we have one."""
    players = [canonical("Rodri", dob="1996-06-22")]
    pid, method = find_match("Rodri Sanchez", "1996-06-22", "Girona", players, {})
    assert pid == "id-rodri"
    assert method == "token_subset+dob"


# ─── Legitimate matches that must keep working ───

def test_extra_surname_still_matches():
    """"Amad Diallo" vs "Amad Diallo Traore" — two shared tokens."""
    players = [canonical("Amad Diallo Traore")]
    pid, method = find_match("Amad Diallo", None, "Manchester United", players, {})
    assert pid == "id-amad-diallo-traore"
    assert method == "token_subset(single)"


def test_full_legal_name_still_matches():
    """"Bruno Fernandes" vs "Bruno Miguel Borges Fernandes"."""
    players = [canonical("Bruno Miguel Borges Fernandes")]
    pid, method = find_match("Bruno Fernandes", None, "Manchester United", players, {})
    assert pid == "id-bruno-miguel-borges-fernandes"
    assert method == "token_subset(single)"


def test_exact_name_still_matches():
    players = [canonical("Erling Haaland")]
    pid, method = find_match("Erling Haaland", None, "Manchester City", players, {})
    assert pid == "id-erling-haaland"
    assert method == "exact_name"


def test_exact_name_plus_dob_still_matches():
    players = [canonical("Erling Haaland", dob="2000-07-21")]
    pid, method = find_match("Erling Haaland", "2000-07-21", "Manchester City",
                             players, {})
    assert method == "exact_name+dob"
    assert pid == "id-erling-haaland"


def test_alias_still_matches():
    players = [canonical("Carlos Henrique Casimiro")]
    alias_map = {normalize_name("Casemiro"): "id-carlos-henrique-casimiro"}
    pid, method = find_match("Casemiro", None, "Manchester United", players, alias_map)
    assert pid == "id-carlos-henrique-casimiro"
    assert method == "alias"


def test_unrelated_name_still_does_not_match():
    players = [canonical("Erling Haaland"), canonical("Bruno Fernandes")]
    pid, _ = find_match("Kylian Mbappe", None, "Real Madrid", players, {})
    assert pid is None
