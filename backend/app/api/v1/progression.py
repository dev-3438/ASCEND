from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.catalog import ACTIVITY_CATALOG
from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.core.exceptions import validation
from app.models.player import PlayerProfile
from app.repositories import progression_repository as prepo
from app.schemas.progression import CompleteActivityRequest
from app.services import notification_service, progression_service, quest_service
from app.services.serialize import ledger_entry

router = APIRouter(prefix="/progression")

# Templates with no dedicated domain endpoint; all module activities must go
# through their module APIs where eligibility is validated server-side.
GENERIC_TEMPLATES = {"study-session", "academic-task"}


@router.get("/summary")
def summary(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return progression_service.summary(db, player)


@router.get("/paths")
def paths(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return progression_service.summary(db, player)["paths"]


@router.get("/ledger")
def ledger(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
           limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    rows, total = prepo.list_ledger(db, player.id, limit=limit, offset=offset)
    return {"items": [ledger_entry(r) for r in rows], "total": total, "limit": limit, "offset": offset}


@router.get("/history")
def history(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
            limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    rows, total = prepo.list_ledger(db, player.id, limit=limit, offset=offset)
    return {"items": [ledger_entry(r) for r in rows], "total": total, "limit": limit, "offset": offset}


@router.post("/complete")
def complete(body: CompleteActivityRequest, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    """Complete a generic catalog activity. The server looks up the reward by
    templateId — clients can never supply an amount."""
    if body.template_id not in GENERIC_TEMPLATES:
        raise validation(
            f"Template '{body.template_id}' must be completed via its module endpoint "
            "(DSA/GATE/Academics/Achievements), where eligibility is validated.",
        )
    template = next((t for t in ACTIVITY_CATALOG if t["id"] == body.template_id), None)
    if template is None:
        raise validation(f"Unknown activity template '{body.template_id}'.")
    occurred = None
    if body.occurred_at:
        occurred = datetime.fromisoformat(body.occurred_at.replace("Z", "+00:00"))
        if occurred.tzinfo is None:
            occurred = occurred.replace(tzinfo=timezone.utc)
    outcome = progression_service.award(
        db, player, activity_id=body.activity_id, amount=int(template["baseXP"]),
        path=template["path"], source_type=f"template:{template['id']}", source_id=body.activity_id,
        title=template["title"], description=(body.metadata or {}).get("description", template["title"]),
        occurred_at=occurred, metadata=body.metadata or {},
    )
    if not outcome.duplicate:
        quest_service.apply_award_side_effects(db, player, outcome)
        notification_service.create(db, player, type="xp-earned", title=f"+{outcome.amount} XP",
                                    description=template["title"], related_path=template["path"], route="/(tabs)/progress")
    db.commit()
    return {
        "transaction": ledger_entry(outcome.transaction),
        "duplicate": outcome.duplicate,
        "summary": progression_service.summary(db, player),
    }
