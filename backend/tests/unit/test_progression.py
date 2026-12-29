from app.services.progression_service import (
    calculate_level, calculate_rank, cumulative_xp_for_level,
    level_progress, xp_required_to_advance_from_level,
)


def test_curve_matches_client_constants():
    assert xp_required_to_advance_from_level(1) == 100
    assert xp_required_to_advance_from_level(2) == 150
    assert xp_required_to_advance_from_level(10) == 550
    assert cumulative_xp_for_level(1) == 0
    assert cumulative_xp_for_level(2) == 100
    assert cumulative_xp_for_level(10) == 2700  # client seed: 3180 total = L10 + 480 in-level


def test_level_boundaries():
    assert calculate_level(0) == 1
    assert calculate_level(99) == 1
    assert calculate_level(100) == 2
    assert calculate_level(2699) == 9
    assert calculate_level(2700) == 10
    assert calculate_level(3180) == 10


def test_level_progress_shape():
    p = level_progress(3180)
    assert p["level"] == 10
    assert p["currentLevelXP"] == 480
    assert p["remainingXP"] == 70
    assert p["xpToNextLevel"] == 550
    assert abs(p["progressRatio"] - 480 / 550) < 1e-9


def test_rank_tiers():
    assert calculate_rank(1)["tier"] == "E"
    assert calculate_rank(4)["tier"] == "E"
    assert calculate_rank(5)["tier"] == "D"
    assert calculate_rank(10)["tier"] == "C"
    assert calculate_rank(20)["tier"] == "B"
    assert calculate_rank(30)["tier"] == "A"
    assert calculate_rank(40)["tier"] == "S"
    assert calculate_rank(99)["maxLevel"] is None
    assert calculate_rank(4)["nextTier"] == "D"
    assert calculate_rank(4)["levelsToNextRank"] == 1
