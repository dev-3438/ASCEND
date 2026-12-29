from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.models.dsa import DsaHistoryEvent
from app.models.player import PlayerProfile
from app.repositories.base import list_owned
from app.schemas.dsa import ContestIn, ProblemIn, SessionIn
from app.services import dsa_service
from app.services.serialize import iso

router = APIRouter(prefix="/dsa")


def _problem_out(r):
    return {"id": r.id, "playerId": r.player_id, "title": r.title, "platform": r.platform, "url": r.url,
            "difficulty": r.difficulty, "topic": r.topic, "subtopic": r.subtopic, "dateSolved": r.date_solved,
            "timeTakenMinutes": r.time_taken_minutes, "notes": r.notes, "solutionReference": r.solution_reference,
            "status": r.status, "attempts": r.attempts, "revisionCount": r.revision_count,
            "createdAt": iso(r.created_at), "updatedAt": iso(r.updated_at)}


def _contest_out(r):
    return {"id": r.id, "playerId": r.player_id, "name": r.name, "platform": r.platform, "date": r.date,
            "problemsAttempted": r.problems_attempted, "problemsSolved": r.problems_solved, "rank": r.rank,
            "ratingBefore": r.rating_before, "ratingAfter": r.rating_after, "notes": r.notes,
            "createdAt": iso(r.created_at), "updatedAt": iso(r.updated_at)}


def _session_out(r):
    return {"id": r.id, "playerId": r.player_id, "date": r.date, "durationMinutes": r.duration_minutes,
            "topicsPracticed": list(r.topics_practiced or []), "problemsAttempted": r.problems_attempted,
            "problemsSolved": r.problems_solved, "notes": r.notes,
            "createdAt": iso(r.created_at), "updatedAt": iso(r.updated_at)}


@router.get("")
def bundle(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    problems, _ = list_owned(db, dsa_service.DsaProblem, player.id, limit=2000)
    contests, _ = list_owned(db, dsa_service.DsaContest, player.id, limit=500)
    sessions, _ = list_owned(db, dsa_service.DsaPracticeSession, player.id, limit=500)
    return {"problems": [_problem_out(r) for r in problems], "contests": [_contest_out(r) for r in contests],
            "sessions": [_session_out(r) for r in sessions]}


@router.post("/problems", status_code=201)
def create_problem(body: ProblemIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = dsa_service.upsert_problem(db, player, body.model_dump(by_alias=False))
    db.commit()
    return _problem_out(row)


@router.patch("/problems/{problem_id}")
def update_problem(problem_id: str, body: ProblemIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True)
    data["id"] = problem_id
    row = dsa_service.upsert_problem(db, player, data, must_exist=True)
    db.commit()
    return _problem_out(row)


@router.post("/problems/{problem_id}/revise")
def revise(problem_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = dsa_service.record_revision(db, player, problem_id)
    db.commit()
    return _problem_out(row)


@router.delete("/problems/{problem_id}")
def delete_problem(problem_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    dsa_service.delete_problem(db, player, problem_id)
    db.commit()
    return {"deleted": problem_id}


@router.post("/contests", status_code=201)
def create_contest(body: ContestIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = dsa_service.upsert_contest(db, player, body.model_dump(by_alias=False))
    db.commit()
    return _contest_out(row)


@router.patch("/contests/{contest_id}")
def update_contest(contest_id: str, body: ContestIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True)
    data["id"] = contest_id
    row = dsa_service.upsert_contest(db, player, data, must_exist=True)
    db.commit()
    return _contest_out(row)


@router.delete("/contests/{contest_id}")
def delete_contest(contest_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    dsa_service.delete_contest(db, player, contest_id)
    db.commit()
    return {"deleted": contest_id}


@router.post("/sessions", status_code=201)
def create_session(body: SessionIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    row = dsa_service.upsert_session(db, player, body.model_dump(by_alias=False))
    db.commit()
    return _session_out(row)


@router.patch("/sessions/{session_id}")
def update_session(session_id: str, body: SessionIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True)
    data["id"] = session_id
    row = dsa_service.upsert_session(db, player, data, must_exist=True)
    db.commit()
    return _session_out(row)


@router.delete("/sessions/{session_id}")
def delete_session(session_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    dsa_service.delete_session(db, player, session_id)
    db.commit()
    return {"deleted": session_id}


@router.get("/statistics")
def statistics(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return dsa_service.statistics(db, player.id)


@router.get("/activity")
def activity(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
             limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    rows, total = list_owned(db, DsaHistoryEvent, player.id, limit=limit, offset=offset,
                             order_by=DsaHistoryEvent.created_at.desc())
    return {"items": [{"id": r.id, "type": r.type, "title": r.title, "description": r.description,
                       "entityType": r.entity_type, "entityId": r.entity_id, "createdAt": iso(r.created_at)} for r in rows],
            "total": total, "limit": limit, "offset": offset}
