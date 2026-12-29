from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.dsa import DsaProblem
from app.repositories.base import get_owned, list_owned


def get_problem(db, player_id, problem_id):
    return get_owned(db, DsaProblem, player_id, problem_id, "Problem")


def find_duplicate(db: Session, player_id: str, title: str, platform: str, url: str | None, exclude_id: str | None = None):
    q = db.query(DsaProblem).filter(
        DsaProblem.player_id == player_id,
        DsaProblem.platform == platform,
        DsaProblem.title == title,
    )
    if exclude_id:
        q = q.filter(DsaProblem.id != exclude_id)
    row = q.one_or_none()
    if row is None and url:
        q2 = db.query(DsaProblem).filter(DsaProblem.player_id == player_id, DsaProblem.url == url)
        if exclude_id:
            q2 = q2.filter(DsaProblem.id != exclude_id)
        row = q2.one_or_none()
    return row


__all__ = ["get_problem", "find_duplicate", "list_owned"]
