from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.models.gate import GateHistoryEvent
from app.models.player import PlayerProfile
from app.repositories import gate_repository as grepo
from app.repositories.base import list_owned
from app.schemas.gate import DppIn, GateProfileIn, GateSubjectIn, GateTopicIn, LectureIn, MockIn, PyqIn, RevisionIn
from app.services import gate_service
from app.services.serialize import iso

router = APIRouter(prefix="/gate")


def _out(r, fields):
    data = {"id": r.id, "playerId": r.player_id}
    for f in fields:
        data[f] = getattr(r, f)
    data["createdAt"] = iso(r.created_at)
    data["updatedAt"] = iso(r.updated_at)
    return data


TOPIC_FIELDS = ["subjectId", "name", "description", "priority", "status", "estimatedHours", "actualHours", "notes", "completionDate"]
# NOTE: ORM attrs are snake_case; map through schema instead for correctness.
from app.schemas.gate import DppOut, GateProfileOut, GateSubjectOut, GateTopicOut, LectureOut, MockOut, PyqOut, RevisionOut


def dump(model_cls, row):
    return model_cls.model_validate(row).model_dump(by_alias=True, mode="json")


@router.get("")
def bundle(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    profile = grepo.get_profile(db, player.id)
    subjects, _ = list_owned(db, gate_service.GateSubject, player.id, limit=500)
    topics, _ = list_owned(db, gate_service.GateTopic, player.id, limit=2000)
    lectures, _ = list_owned(db, gate_service.GateLecture, player.id, limit=1000)
    dpps, _ = list_owned(db, gate_service.GateDppSession, player.id, limit=1000)
    pyqs, _ = list_owned(db, gate_service.GatePyqSession, player.id, limit=1000)
    mocks, _ = list_owned(db, gate_service.GateMockTest, player.id, limit=500)
    revisions, _ = list_owned(db, gate_service.GateRevision, player.id, limit=1000)
    return {
        "profile": dump(GateProfileOut, profile) if profile else None,
        "subjects": [dump(GateSubjectOut, r) for r in subjects],
        "topics": [dump(GateTopicOut, r) for r in topics],
        "lectures": [dump(LectureOut, r) for r in lectures],
        "dppSessions": [dump(DppOut, r) for r in dpps],
        "pyqSessions": [dump(PyqOut, r) for r in pyqs],
        "mocks": [dump(MockOut, r) for r in mocks],
        "revisions": [dump(RevisionOut, r) for r in revisions],
    }


@router.patch("/profile")
def patch_profile(body: GateProfileIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_profile(db, player, body.model_dump(by_alias=False, exclude_unset=True))
    db.commit()
    return dump(GateProfileOut, row)


@router.post("/subjects", status_code=201)
def create_subject(body: GateSubjectIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_subject(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(GateSubjectOut, row)


@router.patch("/subjects/{subject_id}")
def update_subject(subject_id: str, body: GateSubjectIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True); data["id"] = subject_id
    row = gate_service.upsert_subject(db, player, data, must_exist=True)
    db.commit()
    return dump(GateSubjectOut, row)


@router.delete("/subjects/{subject_id}")
def delete_subject(subject_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    gate_service.delete_subject(db, player, subject_id)
    db.commit()
    return {"deleted": subject_id}


@router.post("/topics", status_code=201)
def create_topic(body: GateTopicIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_topic(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(GateTopicOut, row)


@router.post("/topics/progress")
def topic_progress(body: GateTopicIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_topic(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(GateTopicOut, row)


@router.patch("/topics/{topic_id}")
def update_topic(topic_id: str, body: GateTopicIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True); data["id"] = topic_id
    # Fill omitted fields from current row so partial PATCHes don't blank them.
    current = grepo.get_topic(db, player.id, topic_id)
    full = dump(GateTopicOut, current)
    for k in ("subject_id", "name", "description", "priority", "status", "estimated_hours", "actual_hours", "notes", "completion_date"):
        data.setdefault(k, getattr(current, k))
    row = gate_service.upsert_topic(db, player, data, must_exist=True)
    db.commit()
    return dump(GateTopicOut, row)


@router.delete("/topics/{topic_id}")
def delete_topic(topic_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    gate_service.delete_topic(db, player, topic_id)
    db.commit()
    return {"deleted": topic_id}


@router.post("/lectures", status_code=201)
def create_lecture(body: LectureIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_lecture(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(LectureOut, row)


@router.patch("/lectures/{lecture_id}")
def update_lecture(lecture_id: str, body: LectureIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True); data["id"] = lecture_id
    current = gate_service.get_owned(db, gate_service.GateLecture, player.id, lecture_id, "Lecture")
    for k in ("subject_id", "topic_id", "title", "instructor", "duration_minutes", "date", "status", "notes"):
        data.setdefault(k, getattr(current, k))
    row = gate_service.upsert_lecture(db, player, data, must_exist=True)
    db.commit()
    return dump(LectureOut, row)


@router.delete("/lectures/{lecture_id}")
def delete_lecture(lecture_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    gate_service.delete_lecture(db, player, lecture_id)
    db.commit()
    return {"deleted": lecture_id}


@router.post("/dpp", status_code=201)
def create_dpp(body: DppIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_dpp(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(DppOut, row)


@router.delete("/dpp/{session_id}")
def delete_dpp(session_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    gate_service.delete_dpp(db, player, session_id)
    db.commit()
    return {"deleted": session_id}


@router.post("/pyq", status_code=201)
def create_pyq(body: PyqIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_pyq(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(PyqOut, row)


@router.delete("/pyq/{session_id}")
def delete_pyq(session_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    gate_service.delete_pyq(db, player, session_id)
    db.commit()
    return {"deleted": session_id}


@router.post("/mock-tests", status_code=201)
def create_mock(body: MockIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_mock(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(MockOut, row)


@router.patch("/mock-tests/{mock_id}")
def update_mock(mock_id: str, body: MockIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True); data["id"] = mock_id
    current = gate_service.get_owned(db, gate_service.GateMockTest, player.id, mock_id, "Mock test")
    for k in ("name", "date", "total_marks", "marks_obtained", "attempted", "correct", "incorrect", "unattempted", "duration_minutes", "notes"):
        data.setdefault(k, getattr(current, k))
    row = gate_service.upsert_mock(db, player, data, must_exist=True)
    db.commit()
    return dump(MockOut, row)


@router.delete("/mock-tests/{mock_id}")
def delete_mock(mock_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    gate_service.delete_mock(db, player, mock_id)
    db.commit()
    return {"deleted": mock_id}


@router.post("/revisions", status_code=201)
def create_revision(body: RevisionIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = gate_service.upsert_revision(db, player, body.model_dump(by_alias=False))
    db.commit()
    return dump(RevisionOut, row)


@router.delete("/revisions/{revision_id}")
def delete_revision(revision_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    gate_service.delete_revision(db, player, revision_id)
    db.commit()
    return {"deleted": revision_id}


@router.get("/analytics")
def analytics(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return gate_service.analytics(db, player)


@router.get("/history")
def history(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
            limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    rows, total = list_owned(db, GateHistoryEvent, player.id, limit=limit, offset=offset,
                             order_by=GateHistoryEvent.created_at.desc())
    return {"items": [{"id": r.id, "type": r.type, "title": r.title, "description": r.description,
                       "entityType": r.entity_type, "entityId": r.entity_id, "createdAt": iso(r.created_at)} for r in rows],
            "total": total, "limit": limit, "offset": offset}
