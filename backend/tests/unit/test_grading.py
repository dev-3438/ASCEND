from types import SimpleNamespace

from app.services.grading import compute_cgpa, compute_subject_totals, map_grade_band, round_to, term_calculation


def comp(name="C1", max_marks=100, obtained=80):
    return SimpleNamespace(name=name, max_marks=max_marks, obtained_marks=obtained, weightage=None)


def test_rounding_modes():
    assert round_to(2.5, 0, "half-up") == 3.0
    assert round_to(2.4, 0, "half-up") == 2.0
    assert round_to(2.9, 0, "truncate") == 2.0
    assert round_to(2.1, 0, "ceiling") == 3.0
    assert round_to(83.335, 2, "half-up") == 83.34


def test_missing_marks_are_not_zero():
    totals = compute_subject_totals([comp(obtained=50), comp(name="C2", obtained=None)])
    assert totals["complete"] is False
    assert totals["obtained"] is None  # never silently 50/200


def test_invalid_marks_flagged():
    totals = compute_subject_totals([comp(obtained=120)])
    assert totals["complete"] is False
    assert totals["errors"]


def test_band_lookup_uses_highest_satisfied_threshold():
    bands = [
        {"minPercentage": 0, "label": "F", "gradePoints": 0, "pass": False},
        {"minPercentage": 80, "label": "A", "gradePoints": 9, "pass": True},
        {"minPercentage": 60, "label": "B", "gradePoints": 7, "pass": True},
    ]
    assert map_grade_band(85, bands)["label"] == "A"
    assert map_grade_band(60, bands)["label"] == "B"
    assert map_grade_band(59.9, bands)["label"] == "F"


def _subject(sid, credits=4, status="ongoing", finalized=True):
    return SimpleNamespace(id=sid, credits=credits, status=status, marks_finalized=finalized)


def _scheme(kind="grade-points", rules=None):
    return SimpleNamespace(
        kind=kind, rounding_decimals=2, rounding_mode="half-up",
        bands=[
            {"minPercentage": 80, "label": "A", "gradePoints": 9, "pass": True},
            {"minPercentage": 60, "label": "B", "gradePoints": 7, "pass": True},
            {"minPercentage": 0, "label": "F", "gradePoints": 0, "pass": False},
        ],
        rules=rules or {"includeFailed": True, "includeWithdrawn": False, "includeNonCredit": False, "repeatPolicy": "latest-only"},
        cgpa_to_percentage_multiplier=None, cgpa_to_percentage_offset=0.0,
    )


def test_sgpa_credit_weighted():
    term = SimpleNamespace(id="t1", status="ongoing")
    s1, s2 = _subject("s1", credits=4), _subject("s2", credits=2)
    comps = {"s1": [comp(obtained=90)], "s2": [comp(obtained=65)]}
    calc = term_calculation(term, [s1, s2], comps, _scheme())
    # (4*9 + 2*7)/6 = 50/6 = 8.33
    assert calc["sgpa"] == 8.33
    assert calc["creditsIncluded"] == 6


def test_cgpa_latest_only_repeat_policy():
    scheme = _scheme()
    t1 = SimpleNamespace(id="t1", status="completed")
    t2 = SimpleNamespace(id="t2", status="completed")
    # Same subject code attempted twice: first 65 (B=7), latest 90 (A=9) -> latest-only counts A.
    old = SimpleNamespace(id="old", credits=4, status="completed", marks_finalized=True, code="CS101", name="CS")
    new = SimpleNamespace(id="new", credits=4, status="completed", marks_finalized=True, code="CS101", name="CS")
    entries = [(t1, [old], {"old": [comp(obtained=65)]}), (t2, [new], {"new": [comp(obtained=90)]})]
    result = compute_cgpa(entries, scheme)
    assert result["cgpa"] == 9.0
    assert result["includedSubjectIds"] == ["new"]


def test_cgpa_unpointed_subject_dilutes_like_client():
    # Client parity: gradePoints-null subjects contribute 0 weighted points
    # but their credits stay in the denominator (creditsIncluded).
    scheme = _scheme()
    scheme.bands = [
        {"minPercentage": 80, "label": "A", "gradePoints": 9, "pass": True},
        {"minPercentage": 60, "label": "B", "pass": True},  # no gradePoints -> null
        {"minPercentage": 0, "label": "F", "gradePoints": 0, "pass": False},
    ]
    t1 = SimpleNamespace(id="t1", status="completed")
    s1 = _subject("s1", credits=4); s1.code = "CS1"; s1.name = "One"
    s2 = _subject("s2", credits=4); s2.code = "CS2"; s2.name = "Two"
    comps = {"s1": [comp(obtained=90)], "s2": [comp(obtained=70)]}
    result = compute_cgpa([(t1, [s1, s2], comps)], scheme)
    # (4*9 + 4*0) / 8 = 4.5 — NOT 9.0 (pointed-only denominator would be wrong)
    assert result["cgpa"] == 4.5
    assert result["creditsIncluded"] == 8
