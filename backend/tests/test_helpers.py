"""
Tests for utils.helpers
"""

from utils.helpers import normalize_name, split_name, parse_dob_age, parse_market_value


def test_normalize_name_accents():
    assert normalize_name("Hector Bellerin") == "hector bellerin"
    assert normalize_name("Hector Bellerin") == normalize_name("Héctor Bellerín")


def test_normalize_name_punctuation():
    assert normalize_name("Son Heung-min") == "son heung min"
    assert normalize_name("O'Brien") == "obrien"


def test_normalize_name_empty():
    assert normalize_name("") == ""
    assert normalize_name(None) == ""


def test_split_name_normal():
    assert split_name("Mohamed Salah") == ("Mohamed", "Salah")


def test_split_name_single():
    assert split_name("Neymar") == (None, "Neymar")


def test_split_name_multi():
    assert split_name("Pierre-Emerick Aubameyang") == ("Pierre-Emerick", "Aubameyang")


def test_split_name_empty():
    assert split_name("") == (None, None)
    assert split_name(None) == (None, None)


def test_parse_dob_age():
    dob, age = parse_dob_age("Jul 13, 2007 (17)")
    assert dob == "2007-07-13"
    assert age == 17


def test_parse_dob_age_empty():
    assert parse_dob_age("") == (None, None)
    assert parse_dob_age(None) == (None, None)


def test_parse_market_value():
    assert parse_market_value("€85.00m") == "€85.00m"
    assert parse_market_value("-") is None
    assert parse_market_value(None) is None
