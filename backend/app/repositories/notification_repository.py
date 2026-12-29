from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.notification import Notification


def list_for_player(db: Session, player_id: str, *, category: str | None = None, limit: int = 100, offset: int = 0):
    q = db.query(Notification).filter(Notification.player_id == player_id)
    if category:
        q = q.filter(Notification.category == category)
    q = q.order_by(Notification.created_at.desc())
    total = q.count()
    return q.limit(limit).offset(offset).all(), total


def unread_count(db: Session, player_id: str) -> int:
    return db.query(Notification).filter(Notification.player_id == player_id, Notification.read.is_(False)).count()
