"""
WC 2026 — FROZEN national-team constant (TM-001-safe)
=====================================================
The 48 qualified nations + their Transfermarkt verein_id and group, harvested
ONCE and VERIFIED via `wc/scrapers/harvest_team_ids.py` on 2026-05-30 against
.../world-cup/gesamtspielplan/pokalwettbewerb/FIWC.

Verify gates that passed at harvest time:
    Argentina -> 3437 (Group J), Curacao -> 32364 (Group E),
    count == 48, groups A-L, exactly 4 teams per group.

Scrapers/resolver/seed import THIS constant and never re-scrape the team list.
The `verein_id` drives the TM squad page (/{slug}/startseite/verein/{id}); the
slug is TM's German canonical slug and is cosmetic (TM resolves by id).

`fifa_code` is hand-curated FIFA tri-code (NOT harvested) — sanity-check before
relying on it for cross-provider matching.
"""

# country, fifa_code, slug (TM German canonical), verein_id, group
WC_TEAMS_2026 = [
    # ── Group A ──
    {"country": "Czechia",       "fifa_code": "CZE", "slug": "tschechien",                  "verein_id": "3445",  "group": "A"},
    {"country": "Mexico",        "fifa_code": "MEX", "slug": "mexiko",                      "verein_id": "6303",  "group": "A"},
    {"country": "South Africa",  "fifa_code": "RSA", "slug": "sudafrika",                   "verein_id": "3806",  "group": "A"},
    {"country": "South Korea",   "fifa_code": "KOR", "slug": "sudkorea",                    "verein_id": "3589",  "group": "A"},
    # ── Group B ──
    {"country": "Bosnia",        "fifa_code": "BIH", "slug": "bosnien-herzegowina",         "verein_id": "3446",  "group": "B"},
    {"country": "Canada",        "fifa_code": "CAN", "slug": "kanada",                      "verein_id": "3510",  "group": "B"},
    {"country": "Qatar",         "fifa_code": "QAT", "slug": "katar",                       "verein_id": "14162", "group": "B"},
    {"country": "Switzerland",   "fifa_code": "SUI", "slug": "schweiz",                     "verein_id": "3384",  "group": "B"},
    # ── Group C ──
    {"country": "Brazil",        "fifa_code": "BRA", "slug": "brasilien",                   "verein_id": "3439",  "group": "C"},
    {"country": "Haiti",         "fifa_code": "HAI", "slug": "haiti",                       "verein_id": "14161", "group": "C"},
    {"country": "Morocco",       "fifa_code": "MAR", "slug": "marokko",                     "verein_id": "3575",  "group": "C"},
    {"country": "Scotland",      "fifa_code": "SCO", "slug": "schottland",                  "verein_id": "3380",  "group": "C"},
    # ── Group D ──
    {"country": "Australia",     "fifa_code": "AUS", "slug": "australien",                  "verein_id": "3433",  "group": "D"},
    {"country": "Paraguay",      "fifa_code": "PAR", "slug": "paraguay",                    "verein_id": "3581",  "group": "D"},
    {"country": "Turkiye",       "fifa_code": "TUR", "slug": "turkei",                      "verein_id": "3381",  "group": "D"},
    {"country": "USA",           "fifa_code": "USA", "slug": "vereinigte-staaten",          "verein_id": "3505",  "group": "D"},
    # ── Group E ──
    {"country": "Curacao",       "fifa_code": "CUW", "slug": "curacao",                     "verein_id": "32364", "group": "E"},
    {"country": "Ecuador",       "fifa_code": "ECU", "slug": "ecuador",                     "verein_id": "5750",  "group": "E"},
    {"country": "Germany",       "fifa_code": "GER", "slug": "deutschland",                 "verein_id": "3262",  "group": "E"},
    {"country": "Ivory Coast",   "fifa_code": "CIV", "slug": "elfenbeinkuste",              "verein_id": "3591",  "group": "E"},
    # ── Group F ──
    {"country": "Japan",         "fifa_code": "JPN", "slug": "japan",                       "verein_id": "3435",  "group": "F"},
    {"country": "Netherlands",   "fifa_code": "NED", "slug": "niederlande",                 "verein_id": "3379",  "group": "F"},
    {"country": "Sweden",        "fifa_code": "SWE", "slug": "schweden",                    "verein_id": "3557",  "group": "F"},
    {"country": "Tunisia",       "fifa_code": "TUN", "slug": "tunesien",                    "verein_id": "3670",  "group": "F"},
    # ── Group G ──
    {"country": "Belgium",       "fifa_code": "BEL", "slug": "belgien",                     "verein_id": "3382",  "group": "G"},
    {"country": "Egypt",         "fifa_code": "EGY", "slug": "agypten",                     "verein_id": "3672",  "group": "G"},
    {"country": "Iran",          "fifa_code": "IRN", "slug": "iran",                        "verein_id": "3582",  "group": "G"},
    {"country": "New Zealand",   "fifa_code": "NZL", "slug": "neuseeland",                  "verein_id": "9171",  "group": "G"},
    # ── Group H ──
    {"country": "Cape Verde",    "fifa_code": "CPV", "slug": "kap-verde",                   "verein_id": "4311",  "group": "H"},
    {"country": "Saudi Arabia",  "fifa_code": "KSA", "slug": "saudi-arabien",               "verein_id": "3807",  "group": "H"},
    {"country": "Spain",         "fifa_code": "ESP", "slug": "spanien",                     "verein_id": "3375",  "group": "H"},
    {"country": "Uruguay",       "fifa_code": "URU", "slug": "uruguay",                     "verein_id": "3449",  "group": "H"},
    # ── Group I ──
    {"country": "France",        "fifa_code": "FRA", "slug": "frankreich",                  "verein_id": "3377",  "group": "I"},
    {"country": "Iraq",          "fifa_code": "IRQ", "slug": "irak",                        "verein_id": "3560",  "group": "I"},
    {"country": "Norway",        "fifa_code": "NOR", "slug": "norwegen",                    "verein_id": "3440",  "group": "I"},
    {"country": "Senegal",       "fifa_code": "SEN", "slug": "senegal",                     "verein_id": "3499",  "group": "I"},
    # ── Group J ──
    {"country": "Algeria",       "fifa_code": "ALG", "slug": "algerien",                    "verein_id": "3614",  "group": "J"},
    {"country": "Argentina",     "fifa_code": "ARG", "slug": "argentinien",                 "verein_id": "3437",  "group": "J"},
    {"country": "Austria",       "fifa_code": "AUT", "slug": "osterreich",                  "verein_id": "3383",  "group": "J"},
    {"country": "Jordan",        "fifa_code": "JOR", "slug": "jordanien",                   "verein_id": "15737", "group": "J"},
    # ── Group K ──
    {"country": "Colombia",      "fifa_code": "COL", "slug": "kolumbien",                   "verein_id": "3816",  "group": "K"},
    {"country": "DR Congo",      "fifa_code": "COD", "slug": "demokratische-republik-kongo","verein_id": "3854",  "group": "K"},
    {"country": "Portugal",      "fifa_code": "POR", "slug": "portugal",                    "verein_id": "3300",  "group": "K"},
    {"country": "Uzbekistan",    "fifa_code": "UZB", "slug": "usbekistan",                  "verein_id": "3563",  "group": "K"},
    # ── Group L ──
    {"country": "Croatia",       "fifa_code": "CRO", "slug": "kroatien",                    "verein_id": "3556",  "group": "L"},
    {"country": "England",       "fifa_code": "ENG", "slug": "england",                     "verein_id": "3299",  "group": "L"},
    {"country": "Ghana",         "fifa_code": "GHA", "slug": "ghana",                       "verein_id": "3441",  "group": "L"},
    {"country": "Panama",        "fifa_code": "PAN", "slug": "panama",                      "verein_id": "3577",  "group": "L"},
]

# Defensive invariants — cheap guard against accidental edits to the list above.
assert len(WC_TEAMS_2026) == 48, f"expected 48 WC teams, got {len(WC_TEAMS_2026)}"
assert len({t["verein_id"] for t in WC_TEAMS_2026}) == 48, "duplicate verein_id in WC_TEAMS_2026"
assert {t["group"] for t in WC_TEAMS_2026} == set("ABCDEFGHIJKL"), "groups must be A-L"
