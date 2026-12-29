"""Player profile + settings lifecycle. Identity comes from the verified
token (handled in dependencies); usernames are unique case-insensitively."""
from __future__ import annotations

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy.orm import Session

from app.core.exceptions import conflict, validation
from app.models.base import new_id
from app.models.player import PlayerProfile, PlayerSettings
from app.models.user import AppUser
from app.repositories import player_repository as repo
from app.services import progression_service

DEFAULT_ENABLED_PATHS = ["academics", "dsa", "gate", "achievements"]
DEFAULT_NOTIFICATION_PREFS = {
    "xp": True, "quest": True, "achievement": True, "level": True,
    "streak": True, "milestone": True, "system": True,
}


def _validate_timezone(tz: str) -> str:
    try:
        ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        raise validation(f"Unknown IANA timezone '{tz}'.")
    return tz


def create_player(db: Session, user: AppUser, data: dict) -> PlayerProfile:
    username = str(data.get("username", "")).strip()
    if len(username) < 3 or len(username) > 40:
        raise validation("Username must be 3-40 characters.")
    existing = repo.get_by_username(db, username)
    if existing is not None and existing.user_id != user.id:
        raise conflict("username-taken", "That username is already taken.")
    if repo.get_by_user(db, user.id) is not None:
        raise conflict("player-exists", "A player profile already exists for this account.")
    tz = _validate_timezone(data.get("timezone") or "UTC")
    player = PlayerProfile(
        id=new_id(), user_id=user.id, username=username,
        avatar_id=data.get("avatar_id") or "avatar-1",
        education_level=data.get("education_level") or "undergraduate",
        institution_name=data.get("institution_name"),
        timezone=tz, preferred_theme=data.get("preferred_theme") or "system",
    )
    db.add(player)
    db.flush()
    settings = PlayerSettings(
        player_id=player.id, enabled_paths=list(DEFAULT_ENABLED_PATHS),
        notification_preferences=dict(DEFAULT_NOTIFICATION_PREFS),
        reduced_motion=False, week_start_day=1, timezone=tz,
    )
    db.add(settings)
    db.flush()
    return player


def update_player(db: Session, player: PlayerProfile, data: dict) -> PlayerProfile:
    if data.get("username"):
        username = str(data["username"]).strip()
        other = repo.get_by_username(db, username)
        if other is not None and other.id != player.id:
            raise conflict("username-taken", "That username is already taken.")
        player.username = username
    for snake in ("avatar_id", "education_level", "institution_name", "preferred_theme"):
        if data.get(snake) is not None:
            setattr(player, snake, data[snake])
    if data.get("timezone"):
        player.timezone = _validate_timezone(data["timezone"])
        settings = db.get(PlayerSettings, player.id)
        if settings:
            settings.timezone = player.timezone
    db.flush()
    return player


def update_settings(db: Session, player: PlayerProfile, data: dict) -> PlayerSettings:
    settings = db.get(PlayerSettings, player.id)
    if settings is None:
        raise validation("Settings missing for player.")
    if data.get("enabled_paths") is not None:
        paths = data["enabled_paths"]
        if not isinstance(paths, list) or any(p not in progression_service.PATHS for p in paths):
            raise validation("enabledPaths must be a subset of academics/dsa/gate/achievements.")
        settings.enabled_paths = paths
    if data.get("notification_preferences") is not None:
        prefs = data["notification_preferences"]
        if not isinstance(prefs, dict) or any(not isinstance(v, bool) for v in prefs.values()):
            raise validation("notificationPreferences values must be booleans.")
        merged = dict(settings.notification_preferences or {})
        merged.update(prefs)
        settings.notification_preferences = merged
    if data.get("reduced_motion") is not None:
        settings.reduced_motion = bool(data["reduced_motion"])
    if data.get("week_start_day") is not None:
        day = int(data["week_start_day"])
        if not (1 <= day <= 7):
            raise validation("weekStartDay must be 1 (Mon) .. 7 (Sun).")
        settings.week_start_day = day
    if data.get("timezone"):
        settings.timezone = _validate_timezone(data["timezone"])
        player.timezone = settings.timezone
    db.flush()
    return settings


def delete_account(db: Session, player: PlayerProfile, user: AppUser) -> dict:
    """Erases the profile (cascades to all owned rows) and the identity mapping.
    Evidence objects are deleted best-effort by the caller via storage service."""
    from app.models.achievement import EvidenceFile
    evidence_paths = [r.storage_path for r in db.query(EvidenceFile).filter(EvidenceFile.player_id == player.id).all()]
    db.delete(player)
    db.flush()
    db.delete(user)
    db.flush()
    return {"evidence_paths": evidence_paths}
