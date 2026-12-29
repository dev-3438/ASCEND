from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.models.player import PlayerProfile
from app.models.quest import QuestContribution, QuestInstance
from app.repositories.base import list_owned
from app.schemas.quest import PersonalQuestCreate, PersonalQuestUpdate
from app.services import quest_service
from app.services.serialize import quest_out

router = APIRouter(prefix="/quests")


def _out(db, q: QuestInstance) -> dict:
    contribs = db.query(QuestContribution).filter(QuestContribution.quest_id == q.id).all()
    return quest_out(q, [{"sourceActivityId": c.source_activity_id, "amount": int(c.amount)} for c in contribs])


@router.get("")
def list_quests(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
                category: str | None = Query(None), status: str | None = Query(None),
                limit: int = Query(500, ge=1, le=1000), offset: int = Query(0, ge=0)):
    quest_service.ensure_generated(db, player)
    q = db.query(QuestInstance).filter(QuestInstance.player_id == player.id)
    q = q.filter(QuestInstance.path_id.in_(quest_service._enabled_paths(db, player)))
    if category:
        q = q.filter(QuestInstance.category == category)
    if status:
        q = q.filter(QuestInstance.status == status)
    q = q.order_by(QuestInstance.created_at.desc())
    total = q.count()
    rows = q.limit(limit).offset(offset).all()
    result = {"items": [_out(db, r) for r in rows], "total": total, "limit": limit, "offset": offset}
    db.commit()
    return result


@router.get("/daily")
def daily(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    quest_service.ensure_generated(db, player)
    rows = (db.query(QuestInstance).filter(QuestInstance.player_id == player.id, QuestInstance.category == "daily")
            .order_by(QuestInstance.created_at.desc()).limit(50).all())
    result = [_out(db, r) for r in rows]
    db.commit()
    return result


@router.get("/weekly")
def weekly(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    quest_service.ensure_generated(db, player)
    rows = (db.query(QuestInstance).filter(QuestInstance.player_id == player.id, QuestInstance.category == "weekly")
            .order_by(QuestInstance.created_at.desc()).limit(50).all())
    result = [_out(db, r) for r in rows]
    db.commit()
    return result


@router.post("/personal", status_code=201)
def create_personal(body: PersonalQuestCreate, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    q = quest_service.create_personal(db, player, body.model_dump(by_alias=False))
    db.commit()
    return _out(db, q)


@router.get("/{quest_id}")
def get_quest(quest_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return _out(db, quest_service.get_owned_quest(db, player, quest_id))


@router.patch("/{quest_id}")
def update_quest(quest_id: str, body: PersonalQuestUpdate, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    q = quest_service.update_personal(db, player, quest_id, body.model_dump(by_alias=False, exclude_unset=True))
    db.commit()
    return _out(db, q)


@router.post("/{quest_id}/claim")
def claim(quest_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    result = quest_service.claim(db, player, quest_id)
    db.commit()
    return {"quest": _out(db, result["quest"]), "xpAwarded": result["xp_awarded"],
            "transactionId": result["transaction_id"], "duplicate": result["duplicate"]}


@router.post("/{quest_id}/cancel")
def cancel(quest_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    q = quest_service.cancel(db, player, quest_id)
    db.commit()
    return _out(db, q)


@router.post("/{quest_id}/pause")
def pause(quest_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    q = quest_service.set_paused(db, player, quest_id, True)
    db.commit()
    return _out(db, q)


@router.post("/{quest_id}/resume")
def resume(quest_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    q = quest_service.set_paused(db, player, quest_id, False)
    db.commit()
    return _out(db, q)
