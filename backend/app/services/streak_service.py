"""Authoritative streak engine. Local calendar dates in the player's IANA
timezone (stored on the profile); server recomputes the local date from the
event timestamp — client-supplied local dates are never trusted for streaks."""
from __future__ import annotations

from datetime import date, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.orm import Session

from app.core.catalog import STREAK_MILESTONES
from app.models.progression import PlayerStreak
from app.models.player import PlayerProfile


def player_timezone(player: PlayerProfile) -> ZoneInfo:
    try:
        return ZoneInfo(player.timezone or "UTC")
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


def local_date_for(player: PlayerProfile, occurred_at) -> date:
    """occurred_at: aware datetime (any tz). Returns the player's local date."""
    return occurred_at.astimezone(player_timezone(player)).date()


def _ensure(db: Session, player_id: str) -> PlayerStreak:
    row = db.get(PlayerStreak, player_id)
    if row is None:
        row = PlayerStreak(player_id=player_id, current_streak=0, longest_streak=0, last_active_date=None, active_days=[])
        db.add(row)
        db.flush()
    return row


def apply_activity(db: Session, player_id: str, local_date: date) -> dict:
    row = _ensure(db, player_id)
    key = local_date.isoformat()
    last = row.last_active_date
    prev_current = int(row.current_streak or 0)
    changed = False
    reached: int | None = None
    if last == key:
        changed = False
    elif last is not None and (local_date - date.fromisoformat(last)) == timedelta(days=1):
        row.current_streak = prev_current + 1
        changed = True
    else:
        row.current_streak = 1
        changed = True
    if changed:
        row.last_active_date = key
        row.longest_streak = max(int(row.longest_streak or 0), int(row.current_streak))
        days = list(row.active_days or [])
        if key not in days:
            days.append(key)
            days.sort()
            row.active_days = days[-1000:]
        for m in STREAK_MILESTONES:
            if prev_current < m <= int(row.current_streak):
                reached = m
    db.flush()
    return {"current": int(row.current_streak or 0), "longest": int(row.longest_streak or 0), "changed": changed, "reached_milestone": reached}


def current_streak_on(db: Session, player_id: str, today_local: date) -> int:
    row = db.get(PlayerStreak, player_id)
    if row is None or not row.last_active_date:
        return 0
    last = date.fromisoformat(row.last_active_date)
    if last == today_local or last == today_local - timedelta(days=1):
        return int(row.current_streak or 0)
    return 0
