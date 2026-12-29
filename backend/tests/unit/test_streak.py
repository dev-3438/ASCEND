from datetime import date, datetime, timezone

from app.models.player import PlayerProfile
from app.services import streak_service


def _player(tz):
    return PlayerProfile(id="p1", user_id="u1", username="x", avatar_id="a", education_level="undergraduate", timezone=tz, preferred_theme="system")


def test_local_date_uses_player_timezone_not_utc():
    kolkata = _player("Asia/Kolkata")  # UTC+5:30
    # 2026-12-29T19:00Z is already Dec 30 in Kolkata
    assert streak_service.local_date_for(kolkata, datetime(2026, 12, 29, 19, 0, tzinfo=timezone.utc)) == date(2026, 12, 30)
    ny = _player("America/New_York")  # UTC-5 in winter
    assert streak_service.local_date_for(ny, datetime(2026, 12, 30, 2, 0, tzinfo=timezone.utc)) == date(2026, 12, 29)


def test_dst_spring_forward_consecutive_local_days(db_session):
    player = _player("America/New_York")
    # US DST 2026 springs forward Mar 8 (2:00 -> 3:00 local). Local dates still consecutive.
    days = [date(2026, 3, 7), date(2026, 3, 8), date(2026, 3, 9)]
    for d in days:
        streak_service.apply_activity(db_session, player.id, d)
    row = streak_service.prepo.get_streak(db_session, player.id) if hasattr(streak_service, "prepo") else None
    from app.repositories import progression_repository as prepo
    row = prepo.get_streak(db_session, player.id)
    assert row.current_streak == 3
    assert row.longest_streak == 3
    assert streak_service.current_streak_on(db_session, player.id, date(2026, 3, 10)) == 3
    assert streak_service.current_streak_on(db_session, player.id, date(2026, 3, 11)) == 0


def test_same_day_once_gap_restarts_longest_preserved(db_session):
    pid = "p-gap"
    r1 = streak_service.apply_activity(db_session, pid, date(2026, 12, 27))
    assert r1["current"] == 1
    r2 = streak_service.apply_activity(db_session, pid, date(2026, 12, 27))
    assert r2["current"] == 1 and r2["changed"] is False
    streak_service.apply_activity(db_session, pid, date(2026, 12, 28))
    r4 = streak_service.apply_activity(db_session, pid, date(2026, 12, 30))  # skipped 29th
    assert r4["current"] == 1
    assert r4["longest"] == 2


def test_streak_milestone_fires_once(db_session):
    pid = "p-ms"
    streak_service.apply_activity(db_session, pid, date(2026, 12, 25))
    streak_service.apply_activity(db_session, pid, date(2026, 12, 26))
    r = streak_service.apply_activity(db_session, pid, date(2026, 12, 27))
    assert r["reached_milestone"] == 3
    r2 = streak_service.apply_activity(db_session, pid, date(2026, 12, 27))
    assert r2["reached_milestone"] is None
