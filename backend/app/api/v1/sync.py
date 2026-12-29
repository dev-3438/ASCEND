from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.models.activity_event import ActivityEvent
from app.models.player import PlayerProfile
from app.models.sync import SyncOp
from app.schemas.sync import EventIn, MigrateRequest, SyncPushRequest
from app.services import event_service, progression_service, quest_service, sync_service
from app.services.serialize import iso
from app.repositories import notification_repository as nrepo

router = APIRouter(prefix="/sync")


@router.post("/push")
def push(body: SyncPushRequest, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    result = sync_service.push(db, player, [op.model_dump(by_alias=True) for op in body.operations])
    db.commit()
    return result


@router.get("/pull")
def pull(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
         cursor: str | None = Query(None)):
    return sync_service.pull(db, player, cursor)


@router.get("/status")
def status(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    ops = db.query(SyncOp).filter(SyncOp.player_id == player.id).count()
    last = db.query(SyncOp).filter(SyncOp.player_id == player.id).order_by(SyncOp.created_at.desc()).first()
    return {
        "operationsRecorded": ops,
        "lastOperationAt": iso(last.created_at) if last else None,
        "unreadNotifications": nrepo.unread_count(db, player.id),
        "summary": progression_service.summary(db, player),
    }


@router.post("/migrate")
def migrate(body: MigrateRequest, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    quest_service.ensure_generated(db, player)
    report = sync_service.migrate(db, player, body.batch_id, body.payload)
    db.commit()
    return report


@router.post("/events", status_code=201)
def submit_event(body: EventIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    """Direct submission of client-originated events. Only
    CUSTOM_VALIDATED_OBJECTIVE is accepted (see event_service trust model);
    XP-bearing activities go through domain endpoints."""
    outcome = event_service.process_event(
        db, player, ev_type=body.type, source=body.source,
        source_activity_id=body.source_activity_id, occurred_at=body.timestamp,
        metadata=body.metadata, event_id=body.id, client_submitted=True,
    )
    db.commit()
    return outcome


@router.get("/events")
def list_events(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
                limit: int = Query(100, ge=1, le=500)):
    rows = (db.query(ActivityEvent).filter(ActivityEvent.player_id == player.id)
            .order_by(ActivityEvent.received_at.desc()).limit(limit).all())
    return [{"id": r.id, "type": r.type, "source": r.source, "sourceActivityId": r.source_activity_id,
             "occurredAt": iso(r.occurred_at), "receivedAt": iso(r.received_at), "localDate": r.local_date.isoformat(),
             "status": r.status, "metadata": r.metadata_json} for r in rows]
