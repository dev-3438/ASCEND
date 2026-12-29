from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.gate import GateProfile, GateSubject, GateTopic
from app.repositories.base import get_owned


def get_profile(db: Session, player_id: str) -> GateProfile | None:
    return db.query(GateProfile).filter(GateProfile.player_id == player_id).one_or_none()


def get_subject(db, player_id, subject_id):
    return get_owned(db, GateSubject, player_id, subject_id, "Subject")


def get_topic(db, player_id, topic_id):
    return get_owned(db, GateTopic, player_id, topic_id, "Topic")


def topics_of_subject(db: Session, player_id: str, subject_id: str):
    return db.query(GateTopic).filter(GateTopic.player_id == player_id, GateTopic.subject_id == subject_id).all()
