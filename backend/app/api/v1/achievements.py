from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.models.player import PlayerProfile
from app.repositories import achievement_repository as arepo
from app.repositories.base import list_owned
from app.schemas.achievements import AchievementRecordIn, EvidenceInitiateIn
from app.services import achievement_service, records_service
from app.services.serialize import iso

router = APIRouter(prefix="/achievements")


def _record_out(r):
    return {"id": r.id, "playerId": r.player_id, "title": r.title, "category": r.category,
            "description": r.description, "dateAchieved": r.date_achieved, "organization": r.organization,
            "issuingInstitution": r.issuing_institution, "evidenceType": r.evidence_type,
            "evidenceReference": r.evidence_reference, "externalUrl": r.external_url, "notes": r.notes,
            "verificationStatus": r.verification_status, "rarity": r.rarity, "rewardKind": r.reward_kind,
            "xpRewardAmount": int(r.xp_reward_amount), "createdAt": iso(r.created_at), "updatedAt": iso(r.updated_at)}


def _system_out(db, player_id):
    achievement_service.seed_definitions(db)
    unlocks = {u.definition_id: u for u in arepo.unlocks_of(db, player_id)}
    out = []
    for d in arepo.list_definitions(db):
        u = unlocks.get(d.id)
        out.append({
            "id": d.id, "name": d.name, "description": d.description, "category": d.category,
            "rarity": d.rarity, "icon": d.icon, "condition": d.condition, "pathId": d.path_id,
            "rewardXP": int(d.reward_xp), "hidden": bool(d.hidden), "displayOrder": int(d.display_order),
            "unlocked": u is not None, "unlockedAt": iso(u.unlocked_at) if u else None,
        })
    return out


@router.get("")
def bundle(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    records, _ = list_owned(db, records_service.AchievementRecord, player.id, limit=500)
    return {"records": [_record_out(r) for r in records], "system": _system_out(db, player.id)}


@router.get("/unlocked")
def unlocked(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return [s for s in _system_out(db, player.id) if s["unlocked"]]


@router.get("/locked")
def locked(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return [s for s in _system_out(db, player.id) if not s["unlocked"]]


@router.post("", status_code=201)
def create_record(body: AchievementRecordIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = records_service.upsert_record(db, player, body.model_dump(by_alias=False))
    db.commit()
    return _record_out(row)


@router.patch("/{achievement_id}")
def update_record(achievement_id: str, body: AchievementRecordIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True)
    data["id"] = achievement_id
    current = records_service.get_owned(db, records_service.AchievementRecord, player.id, achievement_id, "Achievement")
    for k in ("title", "category", "description", "date_achieved", "organization", "issuing_institution",
              "evidence_type", "evidence_reference", "external_url", "notes", "rarity", "reward_kind"):
        data.setdefault(k, getattr(current, k))
    row = records_service.upsert_record(db, player, data, must_exist=True)
    db.commit()
    return _record_out(row)


@router.delete("/{achievement_id}")
def delete_record(achievement_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    records_service.delete_record(db, player, achievement_id)
    db.commit()
    return {"deleted": achievement_id}


@router.post("/{achievement_id}/evidence")
def initiate_evidence(achievement_id: str, body: EvidenceInitiateIn, request: Request,
                      player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    storage = request.app.state.storage
    result = storage.initiate(db, player, achievement_id, body.filename, body.mime_type, body.size_bytes)
    db.commit()
    return result


@router.post("/{achievement_id}/evidence/{evidence_id}/complete")
def complete_evidence(achievement_id: str, evidence_id: str, request: Request,
                      player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    from app.models.achievement import EvidenceFile
    row = records_service.get_owned(db, EvidenceFile, player.id, evidence_id, "Evidence")
    if row.achievement_id != achievement_id:
        from app.core.exceptions import not_found
        raise not_found("Evidence")
    storage = request.app.state.storage
    completed = storage.complete(db, player, evidence_id)
    db.commit()
    return {"id": completed.id, "status": completed.status, "storagePath": completed.storage_path}


@router.get("/{achievement_id}/evidence/{evidence_id}/url")
def evidence_url(achievement_id: str, evidence_id: str, request: Request,
                 player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    from app.models.achievement import EvidenceFile
    row = records_service.get_owned(db, EvidenceFile, player.id, evidence_id, "Evidence")
    if row.achievement_id != achievement_id:
        from app.core.exceptions import not_found
        raise not_found("Evidence")
    storage = request.app.state.storage
    return storage.view_url(db, player, evidence_id)
