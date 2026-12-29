from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.player import PlayerProfile, PlayerSettings


def get_by_user(db: Session, user_id: str) -> PlayerProfile | None:
    return db.query(PlayerProfile).filter(PlayerProfile.user_id == user_id).one_or_none()


def get_by_username(db: Session, username: str) -> PlayerProfile | None:
    return db.query(PlayerProfile).filter(PlayerProfile.username == username).one_or_none()


def get_settings(db: Session, player_id: str) -> PlayerSettings | None:
    return db.get(PlayerSettings, player_id)
