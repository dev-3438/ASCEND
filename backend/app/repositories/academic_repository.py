from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.academic import (
    AcademicResult, AcademicSubject, AcademicTerm, AssessmentComponent,
    EducationProfile, GradingScheme,
)
from app.repositories.base import find_owned, get_owned, list_owned


def get_profile(db: Session, player_id: str) -> EducationProfile | None:
    return db.query(EducationProfile).filter(EducationProfile.player_id == player_id).one_or_none()


def get_scheme(db: Session, player_id: str, scheme_id: str) -> GradingScheme | None:
    row = find_owned(db, GradingScheme, player_id, scheme_id) if scheme_id else None
    if row is not None:
        return row
    # shared presets have player_id NULL
    return db.query(GradingScheme).filter(GradingScheme.id == scheme_id, GradingScheme.player_id.is_(None)).one_or_none()


def list_schemes(db: Session, player_id: str):
    own = db.query(GradingScheme).filter(GradingScheme.player_id == player_id).all()
    presets = db.query(GradingScheme).filter(GradingScheme.player_id.is_(None), GradingScheme.is_preset.is_(True)).all()
    return presets + own


def get_term(db, player_id, term_id):
    return get_owned(db, AcademicTerm, player_id, term_id, "Term")


def get_subject(db, player_id, subject_id):
    return get_owned(db, AcademicSubject, player_id, subject_id, "Subject")


def subjects_of_term(db: Session, player_id: str, term_id: str):
    return db.query(AcademicSubject).filter(AcademicSubject.player_id == player_id, AcademicSubject.term_id == term_id).all()


def components_of_subject(db: Session, player_id: str, subject_id: str):
    rows = (
        db.query(AssessmentComponent)
        .filter(AssessmentComponent.player_id == player_id, AssessmentComponent.subject_id == subject_id)
        .order_by(AssessmentComponent.sort_order)
        .all()
    )
    return rows


def get_result(db: Session, player_id: str, term_id: str) -> AcademicResult | None:
    return db.query(AcademicResult).filter(AcademicResult.player_id == player_id, AcademicResult.term_id == term_id).one_or_none()


__all__ = ["get_profile", "get_scheme", "list_schemes", "get_term", "get_subject", "subjects_of_term", "components_of_subject", "get_result", "list_owned"]
