"""User achievement records (real-world accomplishments recorded by the user).

XP amounts are fixed server-side from ACHIEVEMENT_XP_BY_KIND at creation and
never change on edit (mirrors the client). Verification: created as
self-reported, or evidence-attached when evidence is supplied; 'verified'
can only be granted by an out-of-band admin process — never by this API."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.catalog import ACHIEVEMENT_XP_BY_KIND
from app.core.exceptions import conflict, not_found, validation

def _assert_id_free(db: Session, model, entity_id: str | None, player_id: str) -> None:
    """Client-generated IDs double as PKs; never let one account squat
    another account's ID (collision surfaces as a clean 409, not a 500)."""
    if entity_id:
        row = db.get(model, entity_id)
        if row is not None and row.player_id != player_id:
            raise conflict("entity-id-conflict", "An entity with this ID already exists under another account.")

from app.models.achievement import AchievementHistoryEvent, AchievementRecord
from app.models.base import new_id
from app.models.player import PlayerProfile
from app.repositories.base import add_tombstone, get_owned
from app.services import event_service, progression_service
from app.services.dsa_service import _try_award


def achievement_activity_id(aid: str) -> str:
    return f"achievements:add:{aid}"


def _hist(db, player_id, type_, title, description, entity_id):
    db.add(AchievementHistoryEvent(id=new_id(), player_id=player_id, type=type_, title=title,
                                   description=description, entity_type="achievement", entity_id=entity_id))
    db.flush()


def _derive_verification(evidence_type: str, evidence_reference: str, external_url: str | None) -> str:
    if evidence_type in ("link", "local-reference") and (str(evidence_reference or "").strip() or str(external_url or "").strip()):
        return "evidence-attached"
    return "self-reported"


def upsert_record(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> AchievementRecord:
    aid = data.get("id")
    existing = db.query(AchievementRecord).filter(AchievementRecord.player_id == player.id, AchievementRecord.id == aid).one_or_none() if aid else None
    if must_exist and existing is None:
        raise not_found("Achievement record")
    if existing is None and aid:
        _assert_id_free(db, AchievementRecord, aid, player.id)
    reward_kind = data.get("reward_kind") or "achievement"
    if reward_kind not in ACHIEVEMENT_XP_BY_KIND:
        raise validation(f"Unknown rewardKind '{reward_kind}'.")
    fields = {
        "title": str(data.get("title", "")).strip(),
        "category": str(data.get("category", "")).strip() or "Other",
        "description": data.get("description", "") or "",
        "date_achieved": data.get("date_achieved", "") or "",
        "organization": data.get("organization", "") or "",
        "issuing_institution": data.get("issuing_institution", "") or "",
        "evidence_type": data.get("evidence_type") or "none",
        "evidence_reference": data.get("evidence_reference", "") or "",
        "external_url": data.get("external_url"),
        "notes": data.get("notes", "") or "",
        "rarity": data.get("rarity") or "common",
    }
    if not fields["title"] or not fields["date_achieved"]:
        raise validation("Title and date achieved are required.")
    verification = _derive_verification(fields["evidence_type"], fields["evidence_reference"], fields["external_url"])
    if existing is None:
        record = AchievementRecord(
            id=aid or new_id(), player_id=player.id, reward_kind=reward_kind,
            xp_reward_amount=int(ACHIEVEMENT_XP_BY_KIND[reward_kind]),
            verification_status=verification, **fields,
        )
        db.add(record)
        db.flush()
        _hist(db, player.id, "achievement-created", "Achievement recorded", f"{record.title} was added to your collection.", record.id)
        _try_award(db, player, activity_id=achievement_activity_id(record.id), amount=int(record.xp_reward_amount),
                   path="achievements", source_type="achievement-record", source_id=record.id,
                   title="Add an achievement", description=f"{record.title} recorded.")
        event_service.process_event(db, player, ev_type="ACHIEVEMENT_ADDED", source="achievements",
                                    source_activity_id=achievement_activity_id(record.id),
                                    occurred_at=record.date_achieved, metadata={"category": record.category})
        return record
    # Edit: reward lane and amount are immutable (mirrors client rule).
    for k, v in fields.items():
        setattr(existing, k, v)
    if existing.verification_status != "verified":
        existing.verification_status = verification
    db.flush()
    _hist(db, player.id, "achievement-updated", "Achievement updated", f"{existing.title} details were edited. Editing never awards XP.", existing.id)
    return existing


def delete_record(db: Session, player: PlayerProfile, achievement_id: str) -> None:
    record = get_owned(db, AchievementRecord, player.id, achievement_id, "Achievement")
    _hist(db, player.id, "achievement-deleted", "Achievement deleted",
          f"{record.title} was deleted. Its XP reward was reversed; this history entry is preserved.", record.id)
    _, total = progression_service.reverse(db, player, [achievement_activity_id(record.id)])
    if total:
        event_service.emit_reversal(db, player, source="achievements",
                                    source_activity_ids=[achievement_activity_id(record.id)], xp_amount=total)
    add_tombstone(db, player.id, "achievement_record", record.id)
    db.delete(record)
    db.flush()
