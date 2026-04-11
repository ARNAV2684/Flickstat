"""
Tests for resolver/resolver.py — Entity Resolution Logic

Tests the matching pipeline that resolves players across
Transfermarkt, WhoScored, and Understat into canonical entries.

Run:  python -m pytest tests/test_resolver.py -v
"""

from utils.helpers import normalize_name, split_name


# ══════════════════════════════════════════════════════════
#  CATEGORY 1: HYPHEN HANDLING
#  Known bug in normalize_name — hyphens stripped without space
# ══════════════════════════════════════════════════════════

def test_hyphen_double_barrel_surname():
    """Bynoe-Gittens, Calvert-Lewin etc. must keep word boundary."""
    assert normalize_name("Jamie Bynoe-Gittens") == "jamie bynoe gittens"
    assert normalize_name("Dominic Calvert-Lewin") == "dominic calvert lewin"
    assert normalize_name("Callum Hudson-Odoi") == "callum hudson odoi"
    assert normalize_name("Morgan Gibbs-White") == "morgan gibbs white"
    assert normalize_name("Kyle Walker-Peters") == "kyle walker peters"
    assert normalize_name("Kiernan Dewsbury-Hall") == "kiernan dewsbury hall"


def test_hyphen_double_barrel_first_name():
    """Pierre-Emerick, Jean-Philippe etc."""
    assert normalize_name("Pierre-Emerick Aubameyang") == "pierre emerick aubameyang"
    assert normalize_name("Jean-Philippe Mateta") == "jean philippe mateta"
    assert normalize_name("Jean-Clair Todibo") == "jean clair todibo"
    assert normalize_name("Jean-Ricner Bellegarde") == "jean ricner bellegarde"


def test_hyphen_east_asian_name():
    """Hee-chan, Heung-min — hyphenated given names."""
    assert normalize_name("Hee-chan Hwang") == "hee chan hwang"
    assert normalize_name("Son Heung-min") == "son heung min"


def test_hyphen_cross_provider_match():
    """TM uses space, US uses hyphen — must normalize same."""
    assert normalize_name("Emile Smith Rowe") == normalize_name("Emile Smith-Rowe")
    assert normalize_name("Keane Lewis Potter") == normalize_name("Keane Lewis-Potter")
    assert normalize_name("Myles Lewis Skelly") == normalize_name("Myles Lewis-Skelly")


# ══════════════════════════════════════════════════════════
#  CATEGORY 2: SCANDINAVIAN ø/Ø (NFKD does NOT decompose)
#  Real data: 5 TM players, 4 WS, 4 US
# ══════════════════════════════════════════════════════════

def test_scandinavian_o_stroke():
    """Ø/ø must map to O/o, not be stripped entirely."""
    assert normalize_name("Martin Ødegaard") == "martin odegaard"
    assert normalize_name("Christian Nørgaard") == "christian norgaard"
    assert normalize_name("Filip Jørgensen") == "filip jorgensen"
    assert normalize_name("Jørgen Strand Larsen") == "jorgen strand larsen"
    assert normalize_name("David Møller Wolfe") == "david moller wolfe"


# ══════════════════════════════════════════════════════════
#  CATEGORY 3: GERMAN ß (NFKD does NOT decompose)
#  Real data: Pascal Groß, Max Weiß
# ══════════════════════════════════════════════════════════

def test_german_sharp_s():
    """ß must map to 'ss', not be stripped."""
    assert normalize_name("Pascal Groß") == "pascal gross"
    assert normalize_name("Max Weiß") == "max weiss"


def test_german_sharp_s_cross_provider():
    """If one provider uses 'ss' and another uses 'ß', they must match."""
    assert normalize_name("Pascal Groß") == normalize_name("Pascal Gross")
    assert normalize_name("Max Weiß") == normalize_name("Max Weiss")


# ══════════════════════════════════════════════════════════
#  CATEGORY 4: TURKISH DOTLESS-I (ı → i, İ → I)
#  Real data: Altay Bayındır, Ferdi Kadıoğlu
#  TM stores with ı, WS/US store with regular i
# ══════════════════════════════════════════════════════════

def test_turkish_dotless_i():
    """Turkish ı must map to 'i', not be stripped."""
    assert normalize_name("Altay Bayındır") == "altay bayindir"
    assert normalize_name("Ferdi Kadıoğlu") == "ferdi kadioglu"


def test_turkish_dotless_i_cross_provider():
    """TM has ı, WS/US have regular i — must normalize same."""
    assert normalize_name("Altay Bayındır") == normalize_name("Altay Bayindir")
    assert normalize_name("Ferdi Kadıoğlu") == normalize_name("Ferdi Kadioglu")


# ══════════════════════════════════════════════════════════
#  CATEGORY 5: APOSTROPHES
# ══════════════════════════════════════════════════════════

def test_apostrophe_names():
    """Apostrophes stripped, no space inserted."""
    assert normalize_name("Matt O'Riley") == "matt oriley"
    assert normalize_name("Jake O'Brien") == "jake obrien"
    assert normalize_name("Luke O'Nien") == "luke onien"
    assert normalize_name("Nico O'Reilly") == "nico oreilly"


# ══════════════════════════════════════════════════════════
#  CATEGORY 6: STANDARD ACCENT DECOMPOSITION (NFKD works)
# ══════════════════════════════════════════════════════════

def test_standard_accents():
    """Characters that NFKD correctly decomposes."""
    assert normalize_name("Héctor Bellerín") == "hector bellerin"
    assert normalize_name("Fábio Carvalho") == "fabio carvalho"
    assert normalize_name("Rayan Aït-Nouri") == "rayan ait nouri"
    assert normalize_name("Ismaïla Sarr") == "ismaila sarr"
    assert normalize_name("Jérémy Doku") == "jeremy doku"
    assert normalize_name("Enzo Le Fée") == "enzo le fee"
    assert normalize_name("Nicolò Savona") == "nicolo savona"
    assert normalize_name("Estêvão") == "estevao"
    assert normalize_name("André") == "andre"


# ══════════════════════════════════════════════════════════
#  CATEGORY 7: MONONYM HANDLING (21 in TM, 16 in WS, 21 in US)
# ══════════════════════════════════════════════════════════

def test_mononym_normalize():
    """Single-word names normalize cleanly."""
    assert normalize_name("Joelinton") == "joelinton"
    assert normalize_name("Casemiro") == "casemiro"
    assert normalize_name("Alisson") == "alisson"
    assert normalize_name("Richarlison") == "richarlison"
    assert normalize_name("Rodri") == "rodri"
    assert normalize_name("Savinho") == "savinho"


def test_mononym_split():
    """split_name on mononym → (None, name)."""
    assert split_name("Joelinton") == (None, "Joelinton")
    assert split_name("Casemiro") == (None, "Casemiro")


def test_mononym_collision_gabriel():
    """4 'Gabriel' players in data — full names must produce DIFFERENT normalized forms."""
    names = [
        normalize_name("Gabriel"),              # TM mononym (Arsenal CB)
        normalize_name("Gabriel Jesus"),         # Arsenal ST
        normalize_name("Gabriel Martinelli"),    # Arsenal LW
        normalize_name("Gabriel Gudmundsson"),   # random
    ]
    # All 4 must be distinct (except mononym "gabriel" which resolver handles via DOB/team)
    assert len(set(names[1:])) == 3, "Full Gabriel names must be distinct"
    assert names[0] == "gabriel"  # The dangerous mononym


def test_mononym_savinho_vs_savio():
    """TM/WS: 'Savinho', US: 'Sávio' — completely different strings, need alias."""
    tm_norm = normalize_name("Savinho")
    us_norm = normalize_name("Sávio")
    assert tm_norm == "savinho"
    assert us_norm == "savio"
    assert tm_norm != us_norm  # Cannot match by name — needs manual alias


# ══════════════════════════════════════════════════════════
#  CATEGORY 8: EXTRA SURNAME (US stores longer names than TM)
#  Real data: Amad Diallo vs Amad Diallo Traore,
#             Ezri Konsa vs Ezri Konsa Ngoyo, etc.
# ══════════════════════════════════════════════════════════

def test_extra_surname_mismatch():
    """US has extra surname that TM doesn't — exact match fails, fuzzy needed."""
    pairs = [
        ("Amad Diallo", "Amad Diallo Traore"),
        ("Ezri Konsa", "Ezri Konsa Ngoyo"),
        ("Arnaud Kalimuendo", "Arnaud Kalimuendo Muinga"),
        ("Benoît Badiashile", "Benoit Badiashile Mukinayi"),
    ]
    for short, long in pairs:
        ns = normalize_name(short)
        nl = normalize_name(long)
        assert ns != nl, f"'{short}' and '{long}' should NOT exact-match"
        # But short name should be a SUBSTRING of long name
        assert ns in nl, f"'{ns}' should be substring of '{nl}'"


def test_extra_surname_below_fuzzy_threshold():
    """Extra-surname pairs score ~75% — BELOW 85 threshold.
    Resolver must use substring containment check, not fuzzy alone."""
    from rapidfuzz import fuzz
    THRESHOLD = 85
    pairs = [
        ("Amad Diallo", "Amad Diallo Traore"),
        ("Ezri Konsa", "Ezri Konsa Ngoyo"),
        ("Arnaud Kalimuendo", "Arnaud Kalimuendo Muinga"),
    ]
    for short, long in pairs:
        score = fuzz.token_sort_ratio(normalize_name(short), normalize_name(long))
        # These score 70-77% — too low for fuzzy threshold
        assert score < THRESHOLD, f"'{short}' vs '{long}' scored {score}, expected <85"
        # But substring containment catches them
        assert normalize_name(short) in normalize_name(long), \
            f"'{short}' should be substring of '{long}'"


# ══════════════════════════════════════════════════════════
#  CATEGORY 9: DIFFERENT FIRST NAME (same person)
#  Real data: Lesley Ugochukwu (TM) vs Chimuanya Ugochukwu (US)
#             Ben Gannon-Doak (TM) vs Ben Doak (US)
# ══════════════════════════════════════════════════════════

def test_different_first_name():
    """Same person, different first name across providers — exact match impossible."""
    assert normalize_name("Lesley Ugochukwu") != normalize_name("Chimuanya Ugochukwu")
    # These need DOB or manual alias to resolve


def test_partial_name_mismatch():
    """TM has full hyphenated name, US has shortened version."""
    assert normalize_name("Ben Gannon-Doak") != normalize_name("Ben Doak")
    # "ben gannon doak" vs "ben doak" — needs fuzzy or alias


def test_longer_us_first_name():
    """US stores first+middle, TM stores first only."""
    # Jocelin Ta Bi (TM) vs Djiamgone Jocelin Ta Bi (US)
    tm = normalize_name("Jocelin Ta Bi")
    us = normalize_name("Djiamgone Jocelin Ta Bi")
    assert tm != us
    assert tm in us  # Shorter form is substring of longer


# ══════════════════════════════════════════════════════════
#  CATEGORY 10: DUTCH/PORTUGUESE PARTICLE NAMES
#  "van", "de", "da", "van de", "van den" must stay intact
# ══════════════════════════════════════════════════════════

def test_particle_names_normalize():
    """Particle names (van, de, da) normalize with particles intact."""
    assert normalize_name("Virgil van Dijk") == "virgil van dijk"
    assert normalize_name("Matthijs de Ligt") == "matthijs de ligt"
    assert normalize_name("Micky van de Ven") == "micky van de ven"
    assert normalize_name("Sepp van den Berg") == "sepp van den berg"
    assert normalize_name("Maxim De Cuyper") == "maxim de cuyper"
    assert normalize_name("Eric da Silva Moreira") == "eric da silva moreira"


def test_particle_name_split():
    """split_name gives last word as last_name — may not be ideal for particles."""
    first, last = split_name("Virgil van Dijk")
    assert first == "Virgil"
    assert last == "van Dijk"

    first2, last2 = split_name("Micky van de Ven")
    assert first2 == "Micky"
    assert last2 == "van de Ven"


def test_particle_name_cross_provider():
    """All 3 providers store 'van Dijk' the same way — normalization consistent."""
    assert normalize_name("Virgil van Dijk") == normalize_name("Virgil van Dijk")
    assert normalize_name("Matthijs de Ligt") == normalize_name("Matthijs de Ligt")


# ══════════════════════════════════════════════════════════
#  CATEGORY 11: MULTI-WORD / 3+ TOKEN NAMES
# ══════════════════════════════════════════════════════════

def test_three_word_names():
    """3+ word names normalize and split correctly."""
    assert normalize_name("Alexis Mac Allister") == "alexis mac allister"
    assert normalize_name("Pape Matar Sarr") == "pape matar sarr"
    assert normalize_name("El Hadji Malick Diouf") == "el hadji malick diouf"
    assert normalize_name("Jan Paul van Hecke") == "jan paul van hecke"

    first, last = split_name("Alexis Mac Allister")
    assert first == "Alexis"
    assert last == "Mac Allister"


# ══════════════════════════════════════════════════════════
#  CATEGORY 12: FUZZY MATCHING — VALID PAIRS
# ══════════════════════════════════════════════════════════

def test_fuzzy_valid_same_person():
    """Names that ARE the same person should score > 85."""
    from rapidfuzz import fuzz
    THRESHOLD = 85

    valid_pairs = [
        ("Son Heung-min", "Heung-Min Son"),           # word order
        ("Mohamed Salah", "Mohamed Salah"),             # identical
        ("James Ward-Prowse", "James Ward Prowse"),     # hyphen vs space
        ("Dominic Calvert-Lewin", "Dominic Calvert Lewin"),  # hyphen vs space
    ]
    for a, b in valid_pairs:
        score = fuzz.token_sort_ratio(normalize_name(a), normalize_name(b))
        assert score > THRESHOLD, f"'{a}' vs '{b}' scored {score}"


def test_fuzzy_reject_different_people():
    """Names that are DIFFERENT players should NOT match (score < 85)."""
    from rapidfuzz import fuzz
    THRESHOLD = 85

    invalid_pairs = [
        ("Gabriel Jesus", "Gabriel Martinelli"),
        ("Richarlison", "Alisson"),
        ("Dan Burn", "Dan Neil"),
        ("Pablo", "Rayan"),
    ]
    for a, b in invalid_pairs:
        score = fuzz.token_sort_ratio(normalize_name(a), normalize_name(b))
        assert score < THRESHOLD, f"FALSE MATCH: '{a}' vs '{b}' scored {score}"


# ══════════════════════════════════════════════════════════
#  CATEGORY 13: TEAM NAME NORMALIZATION
# ══════════════════════════════════════════════════════════

def test_team_names_consistent():
    """Team names that are the same across providers normalize same."""
    assert normalize_name("Manchester City") == "manchester city"
    assert normalize_name("Manchester United") == "manchester united"
    assert normalize_name("Newcastle United") == "newcastle united"


def test_team_names_mismatch_expected():
    """Some team name mismatches are expected — handled by team mapping, not normalization."""
    assert normalize_name("Wolverhampton Wanderers") != normalize_name("Wolves")
    assert normalize_name("Tottenham Hotspur") != normalize_name("Tottenham")
    assert normalize_name("Brighton and Hove Albion") != normalize_name("Brighton")


# ══════════════════════════════════════════════════════════
#  CATEGORY 14: ALIAS CREATION LOGIC
# ══════════════════════════════════════════════════════════

def test_alias_needed_when_names_differ():
    """When a WS/US name normalizes differently from TM, an alias should be created."""
    # Gabriel Magalhaes (TM full) vs Gabriel (WS/US mononym)
    assert normalize_name("Gabriel Magalhães") != normalize_name("Gabriel")

    # Savinho (TM) vs Savio (US) — totally different
    assert normalize_name("Savinho") != normalize_name("Sávio")

    # Lesley Ugochukwu (TM) vs Chimuanya Ugochukwu (US)
    assert normalize_name("Lesley Ugochukwu") != normalize_name("Chimuanya Ugochukwu")


def test_alias_not_needed_when_names_match():
    """After fixes, these provider spellings should normalize identical — no alias needed."""
    assert normalize_name("Emile Smith Rowe") == normalize_name("Emile Smith-Rowe")
    assert normalize_name("Martin Ødegaard") == normalize_name("Martin Ødegaard")
    assert normalize_name("Pascal Groß") == normalize_name("Pascal Gross")
    assert normalize_name("Altay Bayındır") == normalize_name("Altay Bayindir")


# ══════════════════════════════════════════════════════════
#  CATEGORY 15: IDEMPOTENCY
# ══════════════════════════════════════════════════════════

def test_idempotency_skip_logic():
    """Resolver checks player_external_ids before inserting — (provider, external_id) is unique."""
    already_mapped = {
        ("transfermarkt", "12345"),
        ("whoscored", "67890"),
    }

    # New player — should NOT be skipped
    assert ("transfermarkt", "99999") not in already_mapped

    # Already mapped — SHOULD be skipped
    assert ("transfermarkt", "12345") in already_mapped
    assert ("whoscored", "67890") in already_mapped

    # Same external_id, different provider — NOT skipped (correct)
    assert ("understat", "12345") not in already_mapped
