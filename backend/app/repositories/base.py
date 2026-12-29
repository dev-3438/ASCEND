"""Ownership-scoped query helpers. Every lookup is filtered by player_id so
routes/services can never accidentally cross tenant boundaries."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.exceptions import not_found


def get_owned(db: Session, model, player_id: str, entity_id: str, what: str = "Resource"):
    row = db.query(model).filter(model.player_id == player_id, model.id == entity_id).one_or_none()
    if row is None:
        raise not_found(what)
    return row


def find_owned(db: Session, model, player_id: str, entity_id: str):
    return db.query(model).filter(model.player_id == player_id, model.id == entity_id).one_or_none()


def list_owned(db: Session, model, player_id: str, *, limit: int = 200, offset: int = 0, order_by=None):
    q = db.query(model).filter(model.player_id == player_id)
    if order_by is not None:
        q = q.order_by(order_by)
    total = q.count()
    return q.limit(limit).offset(offset).all(), total


def add_tombstone(db: Session, player_id: str, entity_type: str, entity_id: str) -> None:
    """Record a deletion so sync clients learn about it on their next pull.
    Idempotent per (player, entity type, entity id): re-deleting refreshes
    the timestamp instead of violating the uniqueness constraint."""
    from app.models.base import utcnow
    from app.models.sync import Tombstone

    row = (
        db.query(Tombstone)
        .filter(Tombstone.player_id == player_id, Tombstone.entity_type == entity_type, Tombstone.entity_id == entity_id)
        .one_or_none()
    )
    if row is not None:
        row.deleted_at = utcnow()
    else:
        db.add(Tombstone(player_id=player_id, entity_type=entity_type, entity_id=entity_id, deleted_at=utcnow()))
