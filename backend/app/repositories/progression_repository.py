from __future__ import annotations

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.progression import PlayerCounter, PlayerStreak, XpTransaction


def xp_sum(db: Session, player_id: str, path: str | None = None) -> int:
    q = db.query(func.coalesce(func.sum(XpTransaction.amount), 0)).filter(XpTransaction.player_id == player_id)
    if path is not None:
        q = q.filter(XpTransaction.path == path)
    return int(q.scalar() or 0)


def earned_tx_by_activity(db: Session, player_id: str, activity_id: str) -> XpTransaction | None:
    return (
        db.query(XpTransaction)
        .filter(XpTransaction.player_id == player_id, XpTransaction.activity_id == activity_id, XpTransaction.tx_type == "earned")
        .one_or_none()
    )


def posted_tx(db: Session, player_id: str, tx_id: str) -> XpTransaction | None:
    return db.query(XpTransaction).filter(XpTransaction.player_id == player_id, XpTransaction.id == tx_id).one_or_none()


def list_ledger(db: Session, player_id: str, *, limit: int = 100, offset: int = 0):
    q = db.query(XpTransaction).filter(XpTransaction.player_id == player_id).order_by(XpTransaction.created_at.desc())
    total = q.count()
    return q.limit(limit).offset(offset).all(), total


def get_counter(db: Session, player_id: str, key: str) -> int:
    row = db.query(PlayerCounter).filter(PlayerCounter.player_id == player_id, PlayerCounter.key == key).one_or_none()
    return int(row.value) if row else 0


def bump_counter(db: Session, player_id: str, key: str, by: int = 1) -> int:
    row = db.query(PlayerCounter).filter(PlayerCounter.player_id == player_id, PlayerCounter.key == key).one_or_none()
    if row is None:
        row = PlayerCounter(player_id=player_id, key=key, value=by)
        db.add(row)
    else:
        row.value = int(row.value) + by
    db.flush()
    return int(row.value)


def get_streak(db: Session, player_id: str) -> PlayerStreak | None:
    return db.get(PlayerStreak, player_id)
