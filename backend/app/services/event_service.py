"""Activity event ingestion + processing (server mirror of the Phase 4 processor).

Idempotency: unique (player_id, source_key) where source_key = type:source_activity_id,
plus the client event id. Replays return the stored outcome without reprocessing.

Trust model: this service is called by domain services with server-computed
metadata. Client-submitted events (POST /api/v1/events, sync event ops) are
restricted to non-XP-authoritative types; metadata xpAmount/level fields from
clients are ignored — XP totals and level-ups always derive from the ledger.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import validation
from app.models.activity_event import ActivityEvent
from app.models.player import PlayerProfile
from app.repositories import progression_repository as prepo
from app.services import achievement_service, notification_service, quest_service, streak_service

EVENT_TYPES = {
    "ACADEMIC_SUBJECT_CREATED", "ACADEMIC_SUBJECT_COMPLETED", "ACADEMIC_MARKS_FINALIZED",
    "ACADEMIC_TERM_COMPLETED", "ACADEMIC_PROFILE_COMPLETED", "DSA_PROBLEM_SOLVED",
    "DSA_PROBLEM_REVISED", "DSA_CONTEST_COMPLETED", "DSA_PRACTICE_SESSION_COMPLETED",
    "GATE_TOPIC_LEARNING_STARTED", "GATE_TOPIC_COMPLETED", "GATE_SUBJECT_COMPLETED",
    "GATE_LECTURE_COMPLETED", "GATE_DPP_COMPLETED", "GATE_PYQ_COMPLETED",
    "GATE_MOCK_COMPLETED", "GATE_REVISION_COMPLETED", "ACHIEVEMENT_ADDED",
    "STUDY_SESSION_COMPLETED", "XP_EARNED", "CUSTOM_VALIDATED_OBJECTIVE", "ACTIVITY_REVERSED",
}

# Types a client may submit directly (no XP authority attached).
CLIENT_SUBMITTABLE = {"CUSTOM_VALIDATED_OBJECTIVE"}


def _parse_ts(value) -> datetime:
    if isinstance(value, datetime):
        dt = value
    else:
        raw = str(value).replace("Z", "+00:00")
        if len(raw) == 10:  # date-only: anchor at midday UTC so tz conversion keeps the intended local date
            raw = raw + "T12:00:00+00:00"
        dt = datetime.fromisoformat(raw)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt


def process_event(
    db: Session,
    player: PlayerProfile,
    *,
    ev_type: str,
    source: str,
    source_activity_id: str,
    occurred_at,
    metadata: dict | None = None,
    event_id: str | None = None,
    import_mode: bool = False,
    client_submitted: bool = False,
) -> dict:
    if ev_type not in EVENT_TYPES:
        raise validation(f"Unknown event type '{ev_type}'.")
    if client_submitted and ev_type not in CLIENT_SUBMITTABLE:
        raise validation(f"Event type '{ev_type}' cannot be submitted directly by clients.")
    metadata = dict(metadata or {})
    if client_submitted:
        # Never trust client-claimed XP/level metadata.
        metadata.pop("xpAmount", None)
        metadata.pop("levelBefore", None)
        metadata.pop("levelAfter", None)
    occurred = _parse_ts(occurred_at)
    source_key = f"{ev_type}:{source_activity_id}"
    event_id = event_id or str(uuid.uuid4())

    existing = (
        db.query(ActivityEvent)
        .filter(ActivityEvent.player_id == player.id,
                (ActivityEvent.id == event_id) | (ActivityEvent.source_key == source_key))
        .one_or_none()
    )
    if existing is not None:
        return {"duplicate": True, "event_id": existing.id, "completed_quests": [],
                "unlocked_achievements": [], "unlocked_milestones": [], "streak_milestone": None}

    local_date = streak_service.local_date_for(player, occurred)
    ev = ActivityEvent(
        id=event_id, player_id=player.id, type=ev_type, source=source,
        source_activity_id=source_activity_id, source_key=source_key,
        occurred_at=occurred, local_date=local_date, metadata_json=metadata,
        status="pending", schema_version=1, import_mode=import_mode,
    )
    db.add(ev)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        return {"duplicate": True, "event_id": event_id, "completed_quests": [],
                "unlocked_achievements": [], "unlocked_milestones": [], "streak_milestone": None}

    outcome = {"duplicate": False, "event_id": event_id, "completed_quests": [],
               "unlocked_achievements": [], "unlocked_milestones": [], "streak_milestone": None}
    try:
        if ev_type == "ACTIVITY_REVERSED":
            _process_reversal(db, player, metadata, source_activity_id)
            prepo.bump_counter(db, player.id, "ACTIVITY_REVERSED", 1)
        else:
            prepo.bump_counter(db, player.id, ev_type, 1)
            if ev_type == "DSA_PROBLEM_SOLVED" and metadata.get("difficulty") == "hard":
                prepo.bump_counter(db, player.id, "DSA_PROBLEM_SOLVED_HARD", 1)
            if ev_type == "ACHIEVEMENT_ADDED" and metadata.get("category") == "Projects":
                prepo.bump_counter(db, player.id, "ACHIEVEMENT_ADDED_PROJECT", 1)
            streak_res = streak_service.apply_activity(db, player.id, local_date)
            if streak_res.get("reached_milestone"):
                outcome["streak_milestone"] = streak_res["reached_milestone"]
                if not import_mode:
                    notification_service.create(
                        db, player, type="streak-milestone",
                        title=f"{streak_res['reached_milestone']}-day streak",
                        description="You have been active for consecutive days. Keep going — every day counts, and a missed day never erases progress.",
                        route="/(tabs)/progress",
                    )
            outcome["completed_quests"] = quest_service.apply_event_to_quests(
                db, player, ev_type=ev_type, source=source,
                source_activity_id=source_activity_id, metadata=metadata,
            )
            from app.services import progression_service as _ps
            global_level = _ps.calculate_level(prepo.xp_sum(db, player.id))
            outcome["completed_quests"] += quest_service.apply_contextual(
                db, player, global_level=global_level, current_streak=streak_res["current"])
            evaluated = achievement_service.evaluate(db, player)
            outcome["unlocked_achievements"] = evaluated["unlocked_achievements"]
            outcome["unlocked_milestones"] = evaluated["unlocked_milestones"]
        ev.status = "processed"
        db.flush()
    except Exception as exc:  # keep the event retryable; surface the failure
        ev.status = "failed"
        ev.error = f"{type(exc).__name__}: {exc}"[:1000]
        db.flush()
        raise
    return outcome


def _process_reversal(db: Session, player: PlayerProfile, metadata: dict, source_activity_id: str) -> None:
    reversed_ids = metadata.get("sourceActivityIds")
    if not isinstance(reversed_ids, list) or not reversed_ids:
        reversed_ids = [str(metadata.get("sourceActivityId") or source_activity_id)]
    from app.models.quest import QuestContribution, QuestInstance
    quests = db.query(QuestInstance).filter(QuestInstance.player_id == player.id).all()
    for q in quests:
        if q.status in ("CLAIMED", "CANCELLED"):
            continue
        contribs = db.query(QuestContribution).filter(QuestContribution.quest_id == q.id).all()
        removed = [c for c in contribs if c.source_activity_id in reversed_ids]
        if not removed:
            continue
        lost = sum(int(c.amount) for c in removed)
        for c in removed:
            db.delete(c)
        q.current = max(0, int(q.current) - lost)
        if q.status == "COMPLETED":
            q.status = "ACTIVE"
            q.completion_date = None
    db.flush()


def emit_reversal(db: Session, player: PlayerProfile, *, source: str, source_activity_ids: list[str],
                  xp_amount: int = 0, occurred_at=None) -> dict:
    return process_event(
        db, player, ev_type="ACTIVITY_REVERSED", source=source,
        source_activity_id=f"reversal:{','.join(source_activity_ids)}",
        occurred_at=occurred_at or datetime.now(timezone.utc),
        metadata={"sourceActivityIds": source_activity_ids, "xpAmount": xp_amount},
    )
