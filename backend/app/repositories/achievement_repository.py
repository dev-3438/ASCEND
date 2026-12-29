from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.achievement import AchievementDefinition, PlayerAchievementUnlock, PlayerMilestoneUnlock
from app.repositories.base import list_owned


def list_definitions(db: Session):
    return db.query(AchievementDefinition).filter(AchievementDefinition.active.is_(True)).order_by(AchievementDefinition.display_order).all()


def unlocks_of(db: Session, player_id: str):
    return db.query(PlayerAchievementUnlock).filter(PlayerAchievementUnlock.player_id == player_id).all()


def milestone_unlock_ids(db: Session, player_id: str) -> set[str]:
    rows = db.query(PlayerMilestoneUnlock.milestone_id).filter(PlayerMilestoneUnlock.player_id == player_id).all()
    return {r[0] for r in rows}


__all__ = ["list_definitions", "unlocks_of", "milestone_unlock_ids", "list_owned"]
