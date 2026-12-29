from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.core.exceptions import not_found
from app.models.notification import Notification
from app.models.player import PlayerProfile
from app.repositories import notification_repository as nrepo
from app.services.serialize import notification_out

router = APIRouter(prefix="/notifications")


@router.get("")
def list_notifications(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
                       category: str | None = Query(None), limit: int = Query(100, ge=1, le=500),
                       offset: int = Query(0, ge=0)):
    rows, total = nrepo.list_for_player(db, player.id, category=category, limit=limit, offset=offset)
    return {"items": [notification_out(r) for r in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/unread-count")
def unread_count(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return {"unread": nrepo.unread_count(db, player.id)}


@router.post("/read-all")
def read_all(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    updated = (db.query(Notification)
               .filter(Notification.player_id == player.id, Notification.read.is_(False))
               .update({"read": True}, synchronize_session=False))
    db.commit()
    return {"updated": updated}


@router.patch("/{notification_id}/read")
def mark_read(notification_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = db.query(Notification).filter(Notification.player_id == player.id, Notification.id == notification_id).one_or_none()
    if row is None:
        raise not_found("Notification")
    row.read = True
    db.commit()
    return notification_out(row)


@router.delete("/{notification_id}")
def delete_notification(notification_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = db.query(Notification).filter(Notification.player_id == player.id, Notification.id == notification_id).one_or_none()
    if row is None:
        raise not_found("Notification")
    db.delete(row)
    db.commit()
    return {"deleted": notification_id}
