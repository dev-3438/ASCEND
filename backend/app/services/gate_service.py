"""GATE module service. Award rules mirror the client (Phase 3): lecture 15,
DPP 20, PYQ 25, mock 50, topic-learning-stage 10 (once, on first leaving
not-started), revision 10. Topic->assessed emits completion events (no XP)
and can complete a whole subject. Deletes reverse their awards."""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.catalog import GATE_XP_REWARDS
from app.core.exceptions import conflict, not_found, validation

def _assert_id_free(db: Session, model, entity_id: str | None, player_id: str) -> None:
    """Client-generated IDs double as PKs; never let one account squat
    another account's ID (collision surfaces as a clean 409, not a 500)."""
    if entity_id:
        row = db.get(model, entity_id)
        if row is not None and row.player_id != player_id:
            raise conflict("entity-id-conflict", "An entity with this ID already exists under another account.")

from app.models.base import new_id
from app.models.gate import (
    GateDppSession, GateHistoryEvent, GateLecture, GateMockTest, GateProfile,
    GatePyqSession, GateRevision, GateSubject, GateTopic,
)
from app.models.player import PlayerProfile
from app.repositories import gate_repository as grepo
from app.repositories.base import add_tombstone, get_owned
from app.services import event_service, progression_service
from app.services.dsa_service import _try_award

TOPIC_STATUSES = ("not-started", "learning", "practiced", "revised", "assessed")


def lecture_activity_id(lid: str) -> str:
    return f"gate:lecture-completed:{lid}"


def dpp_activity_id(sid: str) -> str:
    return f"gate:dpp:{sid}"


def pyq_activity_id(sid: str) -> str:
    return f"gate:pyq:{sid}"


def mock_activity_id(mid: str) -> str:
    return f"gate:mock:{mid}"


def topic_learning_activity_id(tid: str) -> str:
    return f"gate:topic-learning:{tid}"


def revision_activity_id(rid: str) -> str:
    return f"gate:revision:{rid}"


def _hist(db, player_id, type_, title, description, entity_type, entity_id):
    db.add(GateHistoryEvent(id=new_id(), player_id=player_id, type=type_, title=title,
                            description=description, entity_type=entity_type, entity_id=entity_id))
    db.flush()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def at_least_learning(status: str) -> bool:
    return status != "not-started"


# ---------------------------------------------------------------- profile

def upsert_profile(db: Session, player: PlayerProfile, data: dict) -> GateProfile:
    profile = grepo.get_profile(db, player.id)
    fields = {
        "exam_year": data.get("exam_year"), "paper": data.get("paper", "") or "",
        "preparation_start_date": data.get("preparation_start_date"),
        "target_score": data.get("target_score"), "target_rank": data.get("target_rank"),
        "daily_study_goal_minutes": data.get("daily_study_goal_minutes"),
        "weekly_study_goal_minutes": data.get("weekly_study_goal_minutes"),
        "syllabus_rule": data.get("syllabus_rule") or "assessed-only",
    }
    if fields["syllabus_rule"] not in ("assessed-only", "staged-credit"):
        raise validation("syllabusRule must be assessed-only or staged-credit.")
    if profile is None:
        profile = GateProfile(id=new_id(), player_id=player.id, **fields)
        db.add(profile)
    else:
        for k, v in fields.items():
            setattr(profile, k, v)
    db.flush()
    _hist(db, player.id, "profile-saved", "GATE profile saved", "GATE preparation profile was updated.", "profile", profile.id)
    return profile


# ---------------------------------------------------------------- subjects/topics

def upsert_subject(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> GateSubject:
    sid = data.get("id")
    existing = db.query(GateSubject).filter(GateSubject.player_id == player.id, GateSubject.id == sid).one_or_none() if sid else None
    if must_exist and existing is None:
        raise not_found("Subject")
    if existing is None and sid:
        _assert_id_free(db, GateSubject, sid, player.id)
    fields = {"name": str(data.get("name", "")).strip(), "code": data.get("code", "") or "",
              "paper": data.get("paper", "") or "", "description": data.get("description", "") or ""}
    if not fields["name"]:
        raise validation("Subject name is required.")
    if existing is None:
        subject = GateSubject(id=sid or new_id(), player_id=player.id, **fields)
        db.add(subject)
        db.flush()
        _hist(db, player.id, "subject-created", "Subject created", f"{subject.name} was added.", "subject", subject.id)
        return subject
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    _hist(db, player.id, "subject-updated", "Subject updated", f"{existing.name} details were edited.", "subject", existing.id)
    return existing


def delete_subject(db: Session, player: PlayerProfile, subject_id: str) -> None:
    subject = get_owned(db, GateSubject, player.id, subject_id, "Subject")
    topics = grepo.topics_of_subject(db, player.id, subject_id)
    lectures = db.query(GateLecture).filter(GateLecture.player_id == player.id, GateLecture.subject_id == subject_id).all()
    dpps = db.query(GateDppSession).filter(GateDppSession.player_id == player.id, GateDppSession.subject_id == subject_id).all()
    pyqs = db.query(GatePyqSession).filter(GatePyqSession.player_id == player.id, GatePyqSession.subject_id == subject_id).all()
    topic_ids = [t.id for t in topics]
    revisions = db.query(GateRevision).filter(GateRevision.player_id == player.id, GateRevision.topic_id.in_(topic_ids)).all() if topic_ids else []
    ids: list[str] = []
    ids += [topic_learning_activity_id(t.id) for t in topics]
    ids += [lecture_activity_id(l.id) for l in lectures if l.status == "completed"]
    ids += [dpp_activity_id(d.id) for d in dpps]
    ids += [pyq_activity_id(p.id) for p in pyqs]
    ids += [revision_activity_id(r.id) for r in revisions]
    _hist(db, player.id, "subject-deleted", "Subject deleted", f"{subject.name} and its progress were deleted. Earned rewards were reversed.", "subject", subject.id)
    _, total = progression_service.reverse(db, player, ids)
    if total:
        event_service.emit_reversal(db, player, source="gate", source_activity_ids=ids, xp_amount=total)
    add_tombstone(db, player.id, "gate_subject", subject.id)
    for t in topics:
        add_tombstone(db, player.id, "gate_topic", t.id)
    for l in lectures:
        add_tombstone(db, player.id, "gate_lecture", l.id)
    for d in dpps:
        add_tombstone(db, player.id, "gate_dpp", d.id)
    for p in pyqs:
        add_tombstone(db, player.id, "gate_pyq", p.id)
    for r in revisions:
        add_tombstone(db, player.id, "gate_revision", r.id)
    db.delete(subject)  # cascades topics/lectures/etc.
    db.flush()


def _maybe_topic_learning(db, player, prev_status: str | None, topic: GateTopic):
    if at_least_learning(topic.status) and not (prev_status and at_least_learning(prev_status)):
        _try_award(db, player, activity_id=topic_learning_activity_id(topic.id),
                   amount=int(GATE_XP_REWARDS["topicLearningStage"]), path="gate",
                   source_type="gate-topic-learning", source_id=topic.id,
                   title="Begin learning a GATE topic", description=f"{topic.name} moved to {topic.status}.")
        event_service.process_event(db, player, ev_type="GATE_TOPIC_LEARNING_STARTED", source="gate",
                                    source_activity_id=topic_learning_activity_id(topic.id),
                                    occurred_at=topic.updated_at, metadata={"kind": "topic-learning"})


def _maybe_topic_completion(db, player, prev_status: str | None, topic: GateTopic):
    if prev_status == "assessed" or topic.status != "assessed":
        return
    event_service.process_event(db, player, ev_type="GATE_TOPIC_COMPLETED", source="gate",
                                source_activity_id=f"gate-topic-assessed:{topic.id}:{_now_iso()}",
                                occurred_at=topic.updated_at, metadata={"scope": "topic"})
    siblings = grepo.topics_of_subject(db, player.id, topic.subject_id)
    if siblings and all(t.status == "assessed" for t in siblings):
        event_service.process_event(db, player, ev_type="GATE_SUBJECT_COMPLETED", source="gate",
                                    source_activity_id=f"gate-subject-completed:{topic.subject_id}:{_now_iso()}",
                                    occurred_at=topic.updated_at, metadata={"scope": "subject"})


def upsert_topic(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> GateTopic:
    tid = data.get("id")
    subject_id = data.get("subject_id")
    grepo.get_subject(db, player.id, subject_id)  # ownership/existence
    existing = db.query(GateTopic).filter(GateTopic.player_id == player.id, GateTopic.id == tid).one_or_none() if tid else None
    if must_exist and existing is None:
        raise not_found("Topic")
    if existing is None and tid:
        _assert_id_free(db, GateTopic, tid, player.id)
    status = data.get("status") or "not-started"
    if status not in TOPIC_STATUSES:
        raise validation(f"Unknown topic status '{status}'.")
    fields = {
        "subject_id": subject_id, "name": str(data.get("name", "")).strip(),
        "description": data.get("description", "") or "", "priority": data.get("priority") or "medium",
        "status": status, "estimated_hours": float(data.get("estimated_hours") or 0),
        "actual_hours": float(data.get("actual_hours") or 0), "notes": data.get("notes", "") or "",
        "completion_date": data.get("completion_date"),
    }
    if not fields["name"]:
        raise validation("Topic name is required.")
    if existing is None:
        topic = GateTopic(id=tid or new_id(), player_id=player.id, **fields)
        db.add(topic)
        db.flush()
        _hist(db, player.id, "topic-created", "Topic created", f"{topic.name} was added.", "topic", topic.id)
        _maybe_topic_learning(db, player, None, topic)
        _maybe_topic_completion(db, player, None, topic)
        return topic
    prev_status = existing.status
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    _hist(db, player.id, "topic-status" if prev_status != status else "topic-updated",
          "Topic status changed" if prev_status != status else "Topic updated",
          f"{existing.name}: {prev_status} \u2192 {status}.", "topic", existing.id)
    _maybe_topic_learning(db, player, prev_status, existing)
    _maybe_topic_completion(db, player, prev_status, existing)
    return existing


def delete_topic(db: Session, player: PlayerProfile, topic_id: str) -> None:
    topic = get_owned(db, GateTopic, player.id, topic_id, "Topic")
    revisions = db.query(GateRevision).filter(GateRevision.player_id == player.id, GateRevision.topic_id == topic_id).all()
    ids = [topic_learning_activity_id(topic.id)] + [revision_activity_id(r.id) for r in revisions]
    _hist(db, player.id, "topic-deleted", "Topic deleted", f"{topic.name} was deleted.", "topic", topic.id)
    _, total = progression_service.reverse(db, player, ids)
    if total:
        event_service.emit_reversal(db, player, source="gate", source_activity_ids=ids, xp_amount=total)
    add_tombstone(db, player.id, "gate_topic", topic.id)
    for r in revisions:
        add_tombstone(db, player.id, "gate_revision", r.id)
    for l in db.query(GateLecture).filter(GateLecture.player_id == player.id, GateLecture.topic_id == topic_id).all():
        add_tombstone(db, player.id, "gate_lecture", l.id)
    for d in db.query(GateDppSession).filter(GateDppSession.player_id == player.id, GateDppSession.topic_id == topic_id).all():
        add_tombstone(db, player.id, "gate_dpp", d.id)
    for p in db.query(GatePyqSession).filter(GatePyqSession.player_id == player.id, GatePyqSession.topic_id == topic_id).all():
        add_tombstone(db, player.id, "gate_pyq", p.id)
    db.delete(topic)
    db.flush()


# ---------------------------------------------------------------- lectures & sessions

def upsert_lecture(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> GateLecture:
    lid = data.get("id")
    grepo.get_subject(db, player.id, data.get("subject_id"))
    if data.get("topic_id"):
        grepo.get_topic(db, player.id, data["topic_id"])
    existing = db.query(GateLecture).filter(GateLecture.player_id == player.id, GateLecture.id == lid).one_or_none() if lid else None
    if must_exist and existing is None:
        raise not_found("Lecture")
    if existing is None and lid:
        _assert_id_free(db, GateLecture, lid, player.id)
    fields = {
        "subject_id": data.get("subject_id"), "topic_id": data.get("topic_id"),
        "title": str(data.get("title", "")).strip(), "instructor": data.get("instructor", "") or "",
        "duration_minutes": int(data.get("duration_minutes") or 0), "date": data.get("date", "") or "",
        "status": data.get("status") or "planned", "notes": data.get("notes", "") or "",
    }
    if not fields["title"] or not fields["date"]:
        raise validation("Lecture title and date are required.")
    if existing is None:
        lecture = GateLecture(id=lid or new_id(), player_id=player.id, **fields)
        db.add(lecture)
        db.flush()
        _hist(db, player.id, "lecture-created", "Lecture recorded", f"{lecture.title} was added.", "lecture", lecture.id)
        if lecture.status == "completed":
            _award_lecture(db, player, lecture)
        return lecture
    was_completed = existing.status == "completed"
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    now_completed = existing.status == "completed"
    _hist(db, player.id, "lecture-completed" if now_completed and not was_completed else "lecture-updated",
          "Lecture completed" if now_completed and not was_completed else "Lecture updated",
          f"{existing.title} was edited.", "lecture", existing.id)
    if now_completed and not was_completed:
        _award_lecture(db, player, existing)
    elif was_completed and not now_completed:
        progression_service.reverse(db, player, [lecture_activity_id(existing.id)])
        event_service.emit_reversal(db, player, source="gate", source_activity_ids=[lecture_activity_id(existing.id)],
                                    xp_amount=int(GATE_XP_REWARDS["lectureCompleted"]))
    return existing


def _award_lecture(db, player, lecture: GateLecture):
    _try_award(db, player, activity_id=lecture_activity_id(lecture.id), amount=int(GATE_XP_REWARDS["lectureCompleted"]),
               path="gate", source_type="gate-lecture", source_id=lecture.id,
               title="Complete a GATE lecture", description=f"{lecture.title} completed.")
    event_service.process_event(db, player, ev_type="GATE_LECTURE_COMPLETED", source="gate",
                                source_activity_id=lecture_activity_id(lecture.id),
                                occurred_at=lecture.date, metadata={})


def delete_lecture(db: Session, player: PlayerProfile, lecture_id: str) -> None:
    lecture = get_owned(db, GateLecture, player.id, lecture_id, "Lecture")
    _hist(db, player.id, "lecture-deleted", "Lecture deleted", f"{lecture.title} was deleted.", "lecture", lecture.id)
    _, total = progression_service.reverse(db, player, [lecture_activity_id(lecture.id)])
    if total:
        event_service.emit_reversal(db, player, source="gate", source_activity_ids=[lecture_activity_id(lecture.id)], xp_amount=total)
    add_tombstone(db, player.id, "gate_lecture", lecture.id)
    db.delete(lecture)
    db.flush()


def _session_factory(model, activity_fn, amount_key, ev_type, title, entity_label):
    def upsert(db: Session, player: PlayerProfile, data: dict):
        eid = data.get("id")
        if data.get("subject_id"):
            grepo.get_subject(db, player.id, data["subject_id"])
        if data.get("topic_id"):
            grepo.get_topic(db, player.id, data["topic_id"])
        existing = db.query(model).filter(model.player_id == player.id, model.id == eid).one_or_none() if eid else None
        fields = {k: data.get(k) for k in ("subject_id", "topic_id", "date", "attempted", "correct", "incorrect", "unattempted", "notes", "year", "difficulty")}
        fields = {k: v for k, v in fields.items() if k in model.__table__.columns}
        for int_field in ("attempted", "correct", "incorrect", "unattempted", "year"):
            if int_field in fields:
                fields[int_field] = int(fields[int_field] or 0)
        if existing is None:
            _assert_id_free(db, model, eid, player.id)
            row = model(id=eid or new_id(), player_id=player.id, **fields)
            db.add(row)
            db.flush()
            _hist(db, player.id, f"{entity_label}-created", f"{entity_label.title()} recorded", "Session recorded.", entity_label, row.id)
            _try_award(db, player, activity_id=activity_fn(row.id), amount=int(GATE_XP_REWARDS[amount_key]),
                       path="gate", source_type=f"gate-{entity_label}", source_id=row.id,
                       title=title, description="Session recorded.")
            meta = {}
            if ev_type == "GATE_PYQ_COMPLETED":
                meta = {"attempted": int(row.attempted or 0)}
            event_service.process_event(db, player, ev_type=ev_type, source="gate",
                                        source_activity_id=activity_fn(row.id), occurred_at=row.date, metadata=meta)
            return row
        for k, v in fields.items():
            setattr(existing, k, v)
        db.flush()
        _hist(db, player.id, f"{entity_label}-updated", f"{entity_label.title()} updated", "Session details were edited.", entity_label, existing.id)
        return existing

    def delete(db: Session, player: PlayerProfile, row_id: str) -> None:
        row = get_owned(db, model, player.id, row_id, entity_label.title())
        _hist(db, player.id, f"{entity_label}-deleted", f"{entity_label.title()} deleted", "Session was deleted.", entity_label, row.id)
        _, total = progression_service.reverse(db, player, [activity_fn(row.id)])
        if total:
            event_service.emit_reversal(db, player, source="gate", source_activity_ids=[activity_fn(row.id)], xp_amount=total)
        add_tombstone(db, player.id, f"gate_{entity_label}", row.id)
        db.delete(row)
        db.flush()

    return upsert, delete


upsert_dpp, delete_dpp = _session_factory(GateDppSession, dpp_activity_id, "dppSession", "GATE_DPP_COMPLETED", "Complete a GATE DPP session", "dpp")
upsert_pyq, delete_pyq = _session_factory(GatePyqSession, pyq_activity_id, "pyqSession", "GATE_PYQ_COMPLETED", "Complete a GATE PYQ session", "pyq")


def upsert_mock(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> GateMockTest:
    mid = data.get("id")
    existing = db.query(GateMockTest).filter(GateMockTest.player_id == player.id, GateMockTest.id == mid).one_or_none() if mid else None
    if must_exist and existing is None:
        raise not_found("Mock test")
    if existing is None and mid:
        _assert_id_free(db, GateMockTest, mid, player.id)
    fields = {
        "name": str(data.get("name", "")).strip(), "date": data.get("date", "") or "",
        "total_marks": float(data.get("total_marks") or 0), "marks_obtained": float(data.get("marks_obtained") or 0),
        "attempted": int(data.get("attempted") or 0), "correct": int(data.get("correct") or 0),
        "incorrect": int(data.get("incorrect") or 0), "unattempted": int(data.get("unattempted") or 0),
        "duration_minutes": int(data.get("duration_minutes") or 0), "notes": data.get("notes", "") or "",
    }
    if not fields["name"] or not fields["date"]:
        raise validation("Mock name and date are required.")
    if fields["total_marks"] < 0 or fields["marks_obtained"] < 0:
        raise validation("Marks cannot be negative.")
    if existing is None:
        mock = GateMockTest(id=mid or new_id(), player_id=player.id, **fields)
        db.add(mock)
        db.flush()
        _hist(db, player.id, "mock-created", "Mock test recorded", f"{mock.name} was recorded.", "mock", mock.id)
        _try_award(db, player, activity_id=mock_activity_id(mock.id), amount=int(GATE_XP_REWARDS["mockTest"]),
                   path="gate", source_type="gate-mock", source_id=mock.id,
                   title="Complete a GATE mock test", description=f"{mock.name} recorded.")
        event_service.process_event(db, player, ev_type="GATE_MOCK_COMPLETED", source="gate",
                                    source_activity_id=mock_activity_id(mock.id), occurred_at=mock.date, metadata={})
        return mock
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    _hist(db, player.id, "mock-updated", "Mock test updated", f"{existing.name} details were edited.", "mock", existing.id)
    return existing


def delete_mock(db: Session, player: PlayerProfile, mock_id: str) -> None:
    mock = get_owned(db, GateMockTest, player.id, mock_id, "Mock test")
    _hist(db, player.id, "mock-deleted", "Mock test deleted", f"{mock.name} was deleted.", "mock", mock.id)
    _, total = progression_service.reverse(db, player, [mock_activity_id(mock.id)])
    if total:
        event_service.emit_reversal(db, player, source="gate", source_activity_ids=[mock_activity_id(mock.id)], xp_amount=total)
    add_tombstone(db, player.id, "gate_mock", mock.id)
    db.delete(mock)
    db.flush()


def upsert_revision(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> GateRevision:
    rid = data.get("id")
    grepo.get_topic(db, player.id, data.get("topic_id"))
    existing = db.query(GateRevision).filter(GateRevision.player_id == player.id, GateRevision.id == rid).one_or_none() if rid else None
    if must_exist and existing is None:
        raise not_found("Revision")
    if existing is None and rid:
        _assert_id_free(db, GateRevision, rid, player.id)
    fields = {
        "topic_id": data.get("topic_id"), "revision_number": int(data.get("revision_number") or 1),
        "date": data.get("date", "") or "", "duration_minutes": int(data.get("duration_minutes") or 0),
        "confidence": data.get("confidence"), "notes": data.get("notes", "") or "",
    }
    if not fields["date"]:
        raise validation("Revision date is required.")
    if existing is None:
        row = GateRevision(id=rid or new_id(), player_id=player.id, **fields)
        db.add(row)
        db.flush()
        topic = grepo.get_topic(db, player.id, row.topic_id)
        _hist(db, player.id, "revision-created", "Revision recorded", f"Revision #{row.revision_number} for {topic.name} recorded.", "revision", row.id)
        _try_award(db, player, activity_id=revision_activity_id(row.id), amount=int(GATE_XP_REWARDS["revisionSession"]),
                   path="gate", source_type="gate-revision", source_id=row.id,
                   title="Complete a GATE revision session", description=f"Revision #{row.revision_number} for {topic.name} recorded.")
        event_service.process_event(db, player, ev_type="GATE_REVISION_COMPLETED", source="gate",
                                    source_activity_id=revision_activity_id(row.id), occurred_at=row.date, metadata={"kind": "revision"})
        return row
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    _hist(db, player.id, "revision-updated", "Revision updated", "Revision details were edited.", "revision", existing.id)
    return existing


def delete_revision(db: Session, player: PlayerProfile, revision_id: str) -> None:
    row = get_owned(db, GateRevision, player.id, revision_id, "Revision")
    _hist(db, player.id, "revision-deleted", "Revision deleted", "Revision was deleted.", "revision", row.id)
    _, total = progression_service.reverse(db, player, [revision_activity_id(row.id)])
    if total:
        event_service.emit_reversal(db, player, source="gate", source_activity_ids=[revision_activity_id(row.id)], xp_amount=total)
    add_tombstone(db, player.id, "gate_revision", row.id)
    db.delete(row)
    db.flush()


def topic_completion_weight(status: str, rule: str) -> float:
    if rule == "assessed-only":
        return 1.0 if status == "assessed" else 0.0
    return {"assessed": 1.0, "revised": 0.85, "practiced": 0.6, "learning": 0.25}.get(status, 0.0)


def analytics(db: Session, player: PlayerProfile) -> dict:
    profile = grepo.get_profile(db, player.id)
    rule = profile.syllabus_rule if profile else "assessed-only"
    topics = db.query(GateTopic).filter(GateTopic.player_id == player.id).all()
    subjects = db.query(GateSubject).filter(GateSubject.player_id == player.id).all()
    by_status: dict[str, int] = {}
    for t in topics:
        by_status[t.status] = by_status.get(t.status, 0) + 1
    weight_sum = sum(topic_completion_weight(t.status, rule) for t in topics)
    syllabus = (weight_sum / len(topics) * 100) if topics else 0.0
    lectures = db.query(GateLecture).filter(GateLecture.player_id == player.id).all()
    dpps = db.query(GateDppSession).filter(GateDppSession.player_id == player.id).all()
    dpp_attempted = sum(int(d.attempted or 0) for d in dpps)
    dpp_correct = sum(int(d.correct or 0) for d in dpps)
    mocks = db.query(GateMockTest).filter(GateMockTest.player_id == player.id).all()
    return {
        "syllabusPercent": round(syllabus, 2),
        "syllabusRule": rule,
        "totalTopics": len(topics),
        "assessedTopics": by_status.get("assessed", 0),
        "topicsByStatus": by_status,
        "totalSubjects": len(subjects),
        "lecturesCompleted": sum(1 for l in lectures if l.status == "completed"),
        "lecturesPlanned": sum(1 for l in lectures if l.status != "completed"),
        "dppSessions": len(dpps),
        "dppAccuracy": (dpp_correct / dpp_attempted * 100) if dpp_attempted else None,
        "mockTests": len(mocks),
        "bestMockPercent": max(((m.marks_obtained / m.total_marks * 100) for m in mocks if m.total_marks), default=None),
    }
