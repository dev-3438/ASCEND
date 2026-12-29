from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.quest import QuestContribution, QuestInstance
from app.repositories.base import get_owned, list_owned


def get_quest(db, player_id, quest_id):
    return get_owned(db, QuestInstance, player_id, quest_id, "Quest")


def by_generation_key(db: Session, player_id: str, generation_key: str) -> QuestInstance | None:
    return (
        db.query(QuestInstance)
        .filter(QuestInstance.player_id == player_id, QuestInstance.generation_key == generation_key)
        .one_or_none()
    )


def contributions_of(db: Session, quest_id: str):
    return db.query(QuestContribution).filter(QuestContribution.quest_id == quest_id).all()


__all__ = ["get_quest", "by_generation_key", "contributions_of", "list_owned"]
