from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_player
from app.models.academic import AcademicHistoryEvent
from app.models.player import PlayerProfile
from app.repositories import academic_repository as arepo
from app.repositories.base import list_owned
from app.schemas.academics import EducationProfileIn, EducationProfileOut, FinalizeRequest, GradingSchemeIn, SubjectIn, TermIn
from app.services import academic_service
from app.services.serialize import iso

router = APIRouter(prefix="/academics")


def _subject_payload(db, player, subject_id):
    subject = arepo.get_subject(db, player.id, subject_id)
    return academic_service.subject_out(subject, arepo.components_of_subject(db, player.id, subject_id))


@router.get("")
def bundle(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    profile = arepo.get_profile(db, player.id)
    terms, _ = list_owned(db, academic_service.AcademicTerm, player.id, limit=500)
    subjects, _ = list_owned(db, academic_service.AcademicSubject, player.id, limit=1000)
    return {
        "profile": EducationProfileOut.model_validate(profile).model_dump(by_alias=True, mode="json") if profile else None,
        "terms": [academic_service.term_out(t) for t in terms],
        "subjects": [academic_service.subject_out(s, arepo.components_of_subject(db, player.id, s.id)) for s in subjects],
        "schemes": [academic_service.scheme_out(s) for s in arepo.list_schemes(db, player.id)],
    }


@router.put("/profile")
def upsert_profile(body: EducationProfileIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    profile = academic_service.upsert_profile(db, player, body.model_dump(by_alias=False))
    db.commit()
    return EducationProfileOut.model_validate(profile).model_dump(by_alias=True, mode="json")


@router.get("/schemes")
def list_schemes(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return [academic_service.scheme_out(s) for s in arepo.list_schemes(db, player.id)]


@router.post("/schemes", status_code=201)
def create_scheme(body: GradingSchemeIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    scheme = academic_service.create_scheme(db, player, body.model_dump(by_alias=False))
    db.commit()
    return academic_service.scheme_out(scheme)


@router.patch("/schemes/{scheme_id}")
def update_scheme(scheme_id: str, body: GradingSchemeIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    scheme = academic_service.update_scheme(db, player, scheme_id, body.model_dump(by_alias=False, exclude_unset=True))
    db.commit()
    return academic_service.scheme_out(scheme)


@router.delete("/schemes/{scheme_id}")
def delete_scheme(scheme_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    academic_service.delete_scheme(db, player, scheme_id)
    db.commit()
    return {"deleted": scheme_id}


@router.post("/terms", status_code=201)
def create_term(body: TermIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    term = academic_service.upsert_term(db, player, body.model_dump(by_alias=False))
    db.commit()
    return academic_service.term_out(term)


@router.patch("/terms/{term_id}")
def update_term(term_id: str, body: TermIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True)
    data["id"] = term_id
    term = academic_service.upsert_term(db, player, data, must_exist=True)
    db.commit()
    return academic_service.term_out(term)


@router.get("/terms/{term_id}")
def get_term(term_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return academic_service.term_out(arepo.get_term(db, player.id, term_id))


@router.delete("/terms/{term_id}")
def delete_term(term_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    academic_service.delete_term(db, player, term_id)
    db.commit()
    return {"deleted": term_id}


@router.post("/subjects", status_code=201)
def create_subject(body: SubjectIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    subject, _ = academic_service.upsert_subject(db, player, body.model_dump(by_alias=False))
    db.commit()
    return _subject_payload(db, player, subject.id)


@router.patch("/subjects/{subject_id}")
def update_subject(subject_id: str, body: SubjectIn, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    data = body.model_dump(by_alias=False, exclude_unset=True)
    data["id"] = subject_id
    if "assessments" not in data:
        current = _subject_payload(db, player, subject_id)
        data["assessments"] = [{**a} for a in current["assessments"]]
    subject, _ = academic_service.upsert_subject(db, player, data, must_exist=True)
    db.commit()
    return _subject_payload(db, player, subject.id)


@router.post("/subjects/{subject_id}/finalize")
def finalize_subject(subject_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    academic_service.finalize_subject(db, player, subject_id)
    db.commit()
    return _subject_payload(db, player, subject_id)


@router.post("/subjects/{subject_id}/unfinalize")
def unfinalize_subject(subject_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    academic_service.unfinalize_subject(db, player, subject_id)
    db.commit()
    return _subject_payload(db, player, subject_id)


@router.delete("/subjects/{subject_id}")
def delete_subject(subject_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    academic_service.delete_subject(db, player, subject_id)
    db.commit()
    return {"deleted": subject_id}


@router.post("/results/finalize")
def finalize(body: FinalizeRequest, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    result = academic_service.finalize_term(db, player, body.term_id, body.scheme_id)
    db.commit()
    return result


@router.get("/results/{term_id}")
def get_result(term_id: str, player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    result = arepo.get_result(db, player.id, term_id)
    if result is None:
        from app.core.exceptions import not_found
        raise not_found("Result")
    return result.payload


@router.get("/analytics")
def analytics(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db)):
    return academic_service.analytics(db, player)


@router.get("/history")
def history(player: PlayerProfile = Depends(get_current_player), db: Session = Depends(get_db),
            limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)):
    rows, total = list_owned(db, AcademicHistoryEvent, player.id, limit=limit, offset=offset,
                             order_by=AcademicHistoryEvent.created_at.desc())
    return {"items": [{"id": r.id, "type": r.type, "title": r.title, "description": r.description,
                       "entityType": r.entity_type, "entityId": r.entity_id, "createdAt": iso(r.created_at)} for r in rows],
            "total": total, "limit": limit, "offset": offset}
