"""Academics service. Results are recalculated server-side from stored
components + the player's selected grading scheme — client-calculated
results are never trusted. Missing marks are never treated as zero."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.catalog import ACADEMIC_XP_REWARDS
from app.core.exceptions import AppError, conflict, forbidden, not_found, validation

def _assert_id_free(db: Session, model, entity_id: str | None, player_id: str) -> None:
    """Client-generated IDs double as PKs; never let one account squat
    another account's ID (collision surfaces as a clean 409, not a 500)."""
    if entity_id:
        row = db.get(model, entity_id)
        if row is not None and row.player_id != player_id:
            raise conflict("entity-id-conflict", "An entity with this ID already exists under another account.")

from app.models.academic import (
    AcademicHistoryEvent, AcademicResult, AcademicSubject, AcademicTerm,
    AssessmentComponent, EducationProfile, GradingScheme,
)
from app.models.base import new_id, utcnow
from app.models.player import PlayerProfile
from app.repositories import academic_repository as arepo
from app.repositories.base import add_tombstone
from app.services import event_service, grading, progression_service
from app.services.dsa_service import _try_award
from app.services.serialize import iso


def subject_added_activity_id(sid: str) -> str:
    return f"academics:subject-added:{sid}"


def marks_finalized_activity_id(sid: str) -> str:
    return f"academics:marks-finalized:{sid}"


def semester_completed_activity_id(tid: str) -> str:
    return f"academics:semester-completed:{tid}"


def profile_completed_activity_id(player_id: str) -> str:
    return f"academics:profile-completed:{player_id}"


def _hist(db, player_id, type_, title, description, entity_type, entity_id):
    db.add(AcademicHistoryEvent(id=new_id(), player_id=player_id, type=type_, title=title,
                                description=description, entity_type=entity_type, entity_id=entity_id))
    db.flush()


def subject_out(subject: AcademicSubject, components: list[AssessmentComponent]) -> dict:
    return {
        "id": subject.id, "playerId": subject.player_id, "termId": subject.term_id,
        "name": subject.name, "code": subject.code, "type": subject.type,
        "credits": float(subject.credits), "status": subject.status, "notes": subject.notes,
        "isRepeatAttempt": bool(subject.is_repeat_attempt), "marksFinalized": bool(subject.marks_finalized),
        "assessments": [{
            "id": c.id, "name": c.name, "kind": c.kind, "maxMarks": float(c.max_marks),
            "obtainedMarks": (float(c.obtained_marks) if c.obtained_marks is not None else None),
            "weightage": (float(c.weightage) if c.weightage is not None else None),
            "date": c.date, "status": c.status,
        } for c in components],
        "createdAt": iso(subject.created_at), "updatedAt": iso(subject.updated_at),
    }


def term_out(term: AcademicTerm) -> dict:
    return {
        "id": term.id, "playerId": term.player_id, "name": term.name,
        "academicYearLabel": term.academic_year_label, "termNumber": term.term_number,
        "startDate": term.start_date, "endDate": term.end_date, "status": term.status,
        "resultSnapshot": term.result_snapshot,
        "createdAt": iso(term.created_at), "updatedAt": iso(term.updated_at),
    }


def scheme_out(scheme: GradingScheme) -> dict:
    return {
        "id": scheme.id, "playerId": scheme.player_id, "name": scheme.name,
        "description": scheme.description, "kind": scheme.kind, "bands": scheme.bands or [],
        "roundingDecimals": int(scheme.rounding_decimals), "roundingMode": scheme.rounding_mode,
        "cgpaToPercentageMultiplier": scheme.cgpa_to_percentage_multiplier,
        "cgpaToPercentageOffset": float(scheme.cgpa_to_percentage_offset or 0),
        "rules": scheme.rules or {}, "isPreset": bool(scheme.is_preset),
    }


def _replace_components(db, player_id, subject_id, assessments: list[dict]):
    db.query(AssessmentComponent).filter(
        AssessmentComponent.player_id == player_id, AssessmentComponent.subject_id == subject_id
    ).delete()
    created = []
    for i, a in enumerate(assessments):
        row = AssessmentComponent(
            id=a.get("id") or new_id(), player_id=player_id, subject_id=subject_id,
            name=a.get("name", "") or "", kind=a.get("kind") or "internal",
            max_marks=float(a.get("max_marks") or 0),
            obtained_marks=(float(a["obtained_marks"]) if a.get("obtained_marks") is not None else None),
            weightage=(float(a["weightage"]) if a.get("weightage") is not None else None),
            date=a.get("date"), status=a.get("status") or "entered", sort_order=i,
        )
        db.add(row)
        created.append(row)
    db.flush()
    return created


# ---------------------------------------------------------------- profile & schemes

def upsert_profile(db: Session, player: PlayerProfile, data: dict) -> EducationProfile:
    fields = {
        "education_level": data.get("education_level") or "undergraduate",
        "institution_name": data.get("institution_name", "") or "",
        "university_or_board": data.get("university_or_board", "") or "",
        "course_name": data.get("course_name", "") or "",
        "degree_type": data.get("degree_type", "") or "",
        "branch": data.get("branch", "") or "",
        "admission_year": data.get("admission_year"),
        "expected_graduation_year": data.get("expected_graduation_year"),
        "current_academic_year": data.get("current_academic_year", "") or "",
        "current_term_label": data.get("current_term_label", "") or "",
        "grading_scheme_id": data.get("grading_scheme_id", "") or "",
        "program_structure": data.get("program_structure") or "semester",
        "total_program_terms": data.get("total_program_terms"),
        "required_credits_total": data.get("required_credits_total"),
        "total_program_duration": data.get("total_program_duration", "") or "",
    }
    if fields["program_structure"] not in ("semester", "annual", "custom"):
        raise validation("programStructure must be semester, annual or custom.")
    profile = arepo.get_profile(db, player.id)
    is_new = profile is None
    if is_new:
        profile = EducationProfile(id=data.get("id") or new_id(), player_id=player.id, **fields)
        db.add(profile)
    else:
        for k, v in fields.items():
            setattr(profile, k, v)
    db.flush()
    _hist(db, player.id, "profile-created" if is_new else "profile-updated",
          "Education profile saved", "Education profile was saved.", "profile", profile.id)
    if is_new:
        _try_award(db, player, activity_id=profile_completed_activity_id(player.id),
                   amount=int(ACADEMIC_XP_REWARDS["profileCompleted"]), path="academics",
                   source_type="academic-profile", source_id=profile.id,
                   title="Complete your education profile", description="Education profile completed.")
        event_service.process_event(db, player, ev_type="ACADEMIC_PROFILE_COMPLETED", source="academics",
                                    source_activity_id=profile_completed_activity_id(player.id),
                                    occurred_at=profile.updated_at, metadata={"kind": "profile-completed"})
    return profile


def create_scheme(db: Session, player: PlayerProfile, data: dict) -> GradingScheme:
    _assert_id_free(db, GradingScheme, data.get("id"), player.id)
    scheme = GradingScheme(
        id=data.get("id") or new_id(), player_id=player.id,
        name=str(data.get("name", "")).strip(), description=data.get("description", "") or "",
        kind=data.get("kind") or "grade-points", bands=list(data.get("bands") or []),
        rounding_decimals=int(data.get("rounding_decimals", 2)),
        rounding_mode=data.get("rounding_mode") or "half-up",
        cgpa_to_percentage_multiplier=data.get("cgpa_to_percentage_multiplier"),
        cgpa_to_percentage_offset=float(data.get("cgpa_to_percentage_offset") or 0),
        rules=dict(data.get("rules") or {}), is_preset=False,
    )
    if not scheme.name:
        raise validation("Scheme name is required.")
    db.add(scheme)
    db.flush()
    _hist(db, player.id, "scheme-created", "Grading scheme created", f"{scheme.name} was created.", "scheme", scheme.id)
    return scheme


def update_scheme(db: Session, player: PlayerProfile, scheme_id: str, data: dict) -> GradingScheme:
    scheme = arepo.get_scheme(db, player.id, scheme_id)
    if scheme is None:
        raise validation("Grading scheme not found.")
    if scheme.player_id is None:
        raise forbidden("Preset grading schemes cannot be modified.")
    for k in ("name", "description", "kind", "bands", "rounding_decimals", "rounding_mode",
              "cgpa_to_percentage_multiplier", "cgpa_to_percentage_offset", "rules"):
        if data.get(k) is not None:
            setattr(scheme, k, data[k])
    db.flush()
    _hist(db, player.id, "scheme-updated", "Grading scheme updated", f"{scheme.name} was edited.", "scheme", scheme.id)
    return scheme


def delete_scheme(db: Session, player: PlayerProfile, scheme_id: str) -> None:
    scheme = arepo.get_scheme(db, player.id, scheme_id)
    if scheme is None:
        raise validation("Grading scheme not found.")
    if scheme.player_id is None:
        raise forbidden("Preset grading schemes cannot be deleted.")
    _hist(db, player.id, "scheme-deleted", "Grading scheme deleted", f"{scheme.name} was deleted.", "scheme", scheme.id)
    add_tombstone(db, player.id, "grading_scheme", scheme.id)
    db.delete(scheme)
    db.flush()


# ---------------------------------------------------------------- terms & subjects

def upsert_term(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> AcademicTerm:
    tid = data.get("id")
    existing = db.query(AcademicTerm).filter(AcademicTerm.player_id == player.id, AcademicTerm.id == tid).one_or_none() if tid else None
    if must_exist and existing is None:
        raise not_found("Term")
    if existing is None and tid:
        _assert_id_free(db, AcademicTerm, tid, player.id)
    fields = {
        "name": str(data.get("name", "")).strip(),
        "academic_year_label": data.get("academic_year_label", "") or "",
        "term_number": data.get("term_number"),
        "start_date": data.get("start_date"), "end_date": data.get("end_date"),
        "status": data.get("status") or "ongoing",
    }
    if not fields["name"]:
        raise validation("Term name is required.")
    if fields["status"] not in ("upcoming", "ongoing", "completed"):
        raise validation("Term status must be upcoming, ongoing or completed.")
    if existing is None:
        term = AcademicTerm(id=tid or new_id(), player_id=player.id, **fields)
        db.add(term)
        db.flush()
        _hist(db, player.id, "term-created", "Term created", f"{term.name} was added.", "term", term.id)
        if term.status == "completed":
            _award_semester(db, player, term)
        return term
    was_completed = existing.status == "completed"
    for k, v in fields.items():
        setattr(existing, k, v)
    if was_completed and existing.status != "completed":
        # Reopening a term reverses the semester reward (snapshot is kept as history).
        progression_service.reverse(db, player, [semester_completed_activity_id(existing.id)])
        event_service.emit_reversal(db, player, source="academics",
                                    source_activity_ids=[semester_completed_activity_id(existing.id)],
                                    xp_amount=int(ACADEMIC_XP_REWARDS["semesterCompleted"]))
        _hist(db, player.id, "term-reopened", "Term reopened", f"{existing.name} was reopened; semester reward reversed.", "term", existing.id)
    else:
        _hist(db, player.id, "term-updated", "Term updated", f"{existing.name} details were edited.", "term", existing.id)
    db.flush()
    if not was_completed and existing.status == "completed":
        _award_semester(db, player, existing)
    return existing


def _award_semester(db, player, term: AcademicTerm):
    _try_award(db, player, activity_id=semester_completed_activity_id(term.id),
               amount=int(ACADEMIC_XP_REWARDS["semesterCompleted"]), path="academics",
               source_type="academic-term", source_id=term.id,
               title="Complete a semester", description=f"{term.name} marked completed.")
    event_service.process_event(db, player, ev_type="ACADEMIC_TERM_COMPLETED", source="academics",
                                source_activity_id=semester_completed_activity_id(term.id),
                                occurred_at=term.updated_at, metadata={"scope": "term"})


def delete_term(db: Session, player: PlayerProfile, term_id: str) -> None:
    term = arepo.get_term(db, player.id, term_id)
    subjects = arepo.subjects_of_term(db, player.id, term_id)
    ids: list[str] = []
    for s in subjects:
        ids.append(subject_added_activity_id(s.id))
        ids.append(marks_finalized_activity_id(s.id))
    ids.append(semester_completed_activity_id(term.id))
    _hist(db, player.id, "term-deleted", "Term deleted", f"{term.name} and its subjects were deleted. Rewards were reversed.", "term", term.id)
    _, total = progression_service.reverse(db, player, ids)
    if total:
        event_service.emit_reversal(db, player, source="academics", source_activity_ids=ids, xp_amount=total)
    add_tombstone(db, player.id, "academic_term", term.id)
    for s in subjects:
        add_tombstone(db, player.id, "academic_subject", s.id)
    db.delete(term)
    db.flush()


def _finalize_subject_flow(db, player, subject: AcademicSubject) -> None:
    components = arepo.components_of_subject(db, player.id, subject.id)
    totals = grading.compute_subject_totals(components)
    if not totals["complete"]:
        raise validation("Subject marks are incomplete (missing or invalid component marks) and cannot be finalized.")
    subject.marks_finalized = True
    db.flush()
    _try_award(db, player, activity_id=marks_finalized_activity_id(subject.id),
               amount=int(ACADEMIC_XP_REWARDS["marksFinalized"]), path="academics",
               source_type="academic-marks", source_id=subject.id,
               title="Enter finalized subject marks", description=f"{subject.name} marks finalized.")
    event_service.process_event(db, player, ev_type="ACADEMIC_MARKS_FINALIZED", source="academics",
                                source_activity_id=marks_finalized_activity_id(subject.id),
                                occurred_at=subject.updated_at, metadata={"kind": "marks-finalized"})
    _hist(db, player.id, "marks-finalized", "Marks finalized", f"{subject.name} marks were finalized.", "marks", subject.id)


def _unfinalize_subject_flow(db, player, subject: AcademicSubject) -> None:
    subject.marks_finalized = False
    db.flush()
    _, total = progression_service.reverse(db, player, [marks_finalized_activity_id(subject.id)])
    if total:
        event_service.emit_reversal(db, player, source="academics",
                                    source_activity_ids=[marks_finalized_activity_id(subject.id)],
                                    xp_amount=int(ACADEMIC_XP_REWARDS["marksFinalized"]))
    _hist(db, player.id, "marks-unfinalized", "Marks unfinalized", f"{subject.name} marks were unfinalized; its reward was reversed.", "marks", subject.id)


def upsert_subject(db: Session, player: PlayerProfile, data: dict, must_exist: bool = False) -> tuple[AcademicSubject, list[AssessmentComponent]]:
    sid = data.get("id")
    term_id = data.get("term_id")
    arepo.get_term(db, player.id, term_id)
    existing = db.query(AcademicSubject).filter(AcademicSubject.player_id == player.id, AcademicSubject.id == sid).one_or_none() if sid else None
    if must_exist and existing is None:
        raise not_found("Subject")
    if existing is None and sid:
        _assert_id_free(db, AcademicSubject, sid, player.id)
    credits = float(data.get("credits") or 0)
    if credits < 0:
        raise validation("Credits cannot be negative.")
    fields = {
        "term_id": term_id, "name": str(data.get("name", "")).strip(),
        "code": data.get("code", "") or "", "type": data.get("type") or "theory",
        "credits": credits, "status": data.get("status") or "ongoing",
        "notes": data.get("notes", "") or "", "is_repeat_attempt": bool(data.get("is_repeat_attempt")),
    }
    if not fields["name"]:
        raise validation("Subject name is required.")
    want_finalized = bool(data.get("marks_finalized"))
    if existing is None:
        subject = AcademicSubject(id=sid or new_id(), player_id=player.id, marks_finalized=False, **fields)
        db.add(subject)
        db.flush()
        components = _replace_components(db, player.id, subject.id, list(data.get("assessments") or []))
        _hist(db, player.id, "subject-created", "Subject created", f"{subject.name} was added.", "subject", subject.id)
        _try_award(db, player, activity_id=subject_added_activity_id(subject.id),
                   amount=int(ACADEMIC_XP_REWARDS["subjectAdded"]), path="academics",
                   source_type="academic-subject", source_id=subject.id,
                   title="Add a subject", description=f"{subject.name} was added to the Academics module.")
        event_service.process_event(db, player, ev_type="ACADEMIC_SUBJECT_CREATED", source="academics",
                                    source_activity_id=subject_added_activity_id(subject.id),
                                    occurred_at=subject.updated_at, metadata={"kind": "subject-created"})
        if want_finalized:
            _finalize_subject_flow(db, player, subject)
            components = arepo.components_of_subject(db, player.id, subject.id)
        return subject, components
    prev_status = existing.status
    prev_finalized = bool(existing.marks_finalized)
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    components = _replace_components(db, player.id, subject.id, list(data.get("assessments") or []))
    if prev_status != "completed" and existing.status == "completed":
        _hist(db, player.id, "subject-updated", "Subject completed", f"{existing.name} was marked completed.", "subject", existing.id)
        event_service.process_event(db, player, ev_type="ACADEMIC_SUBJECT_COMPLETED", source="academics",
                                    source_activity_id=f"academics:subject-completed:{subject_id}",
                                    occurred_at=existing.updated_at, metadata={"scope": "subject"})
    else:
        _hist(db, player.id, "subject-updated", "Subject updated", f"{existing.name} details were edited.", "subject", existing.id)
    if want_finalized and not prev_finalized:
        _finalize_subject_flow(db, player, existing)
    elif prev_finalized and not want_finalized:
        _unfinalize_subject_flow(db, player, existing)
    components = arepo.components_of_subject(db, player.id, existing.id)
    return existing, components


def finalize_subject(db: Session, player: PlayerProfile, subject_id: str):
    subject = arepo.get_subject(db, player.id, subject_id)
    if not subject.marks_finalized:
        _finalize_subject_flow(db, player, subject)
    return subject, arepo.components_of_subject(db, player.id, subject.id)


def unfinalize_subject(db: Session, player: PlayerProfile, subject_id: str):
    subject = arepo.get_subject(db, player.id, subject_id)
    if subject.marks_finalized:
        _unfinalize_subject_flow(db, player, subject)
    return subject, arepo.components_of_subject(db, player.id, subject.id)


def delete_subject(db: Session, player: PlayerProfile, subject_id: str) -> None:
    subject = arepo.get_subject(db, player.id, subject_id)
    ids = [subject_added_activity_id(subject.id), marks_finalized_activity_id(subject.id)]
    _hist(db, player.id, "subject-deleted", "Subject deleted",
          f"{subject.name} was deleted. Its rewards were reversed; this history entry is preserved.", "subject", subject.id)
    _, total = progression_service.reverse(db, player, ids)
    event_service.emit_reversal(db, player, source="academics", source_activity_ids=ids,
                                xp_amount=total)
    add_tombstone(db, player.id, "academic_subject", subject.id)
    db.delete(subject)
    db.flush()


# ---------------------------------------------------------------- finalize & analytics

def _resolve_scheme(db: Session, player: PlayerProfile, scheme_id: str | None) -> GradingScheme:
    profile = arepo.get_profile(db, player.id)
    sid = scheme_id or (profile.grading_scheme_id if profile else "")
    scheme = arepo.get_scheme(db, player.id, sid) if sid else None
    if scheme is None:
        raise validation("No grading scheme selected. Set one on your education profile or pass schemeId.")
    return scheme


def finalize_term(db: Session, player: PlayerProfile, term_id: str, scheme_id: str | None = None) -> dict:
    term = arepo.get_term(db, player.id, term_id)
    scheme = _resolve_scheme(db, player, scheme_id)
    subjects = arepo.subjects_of_term(db, player.id, term_id)
    comps = {s.id: arepo.components_of_subject(db, player.id, s.id) for s in subjects}
    calc = grading.term_calculation(term, subjects, comps, scheme, has_snapshot=False)
    calcs = calc.pop("_calcs")
    calc.pop("_included", None)
    calculated_at = utcnow()
    snapshot = {
        "termId": term.id, "schemeId": scheme.id, "sgpa": calc["sgpa"], "sgpaRaw": calc["sgpaRaw"],
        "percentage": calc["percentage"], "creditsEarned": calc["creditsEarned"],
        "creditsAttempted": calc["creditsAttempted"], "creditsIncluded": calc["creditsIncluded"],
        "calculatedAt": iso(calculated_at),
    }
    result = arepo.get_result(db, player.id, term.id)
    if result is None:
        result = AcademicResult(id=new_id(), player_id=player.id, term_id=term.id, scheme_id=scheme.id)
        db.add(result)
    result.scheme_id = scheme.id
    result.sgpa = calc["sgpa"]
    result.sgpa_raw = calc["sgpaRaw"]
    result.percentage = calc["percentage"]
    result.credits_earned = calc["creditsEarned"]
    result.credits_attempted = calc["creditsAttempted"]
    result.credits_included = calc["creditsIncluded"]
    result.payload = {**calc, **snapshot}
    db.flush()
    term.result_snapshot = snapshot
    db.flush()
    # Finalize complete subjects (marks XP once per subject via ledger idempotency).
    for s in subjects:
        if calcs[s.id]["complete"] and not s.marks_finalized:
            _finalize_subject_flow(db, player, s)
    _hist(db, player.id, "term-completed", "Result finalized",
          f"{term.name} result was finalized against scheme \u201c{scheme.name}\u201d.", "term", term.id)
    return {**snapshot, "payload": result.payload}


def sorted_terms(db: Session, player_id: str) -> list[AcademicTerm]:
    terms = db.query(AcademicTerm).filter(AcademicTerm.player_id == player_id).all()
    return sorted(terms, key=lambda t: (t.term_number is None, t.term_number or 0, t.created_at.isoformat()))


def analytics(db: Session, player: PlayerProfile) -> dict:
    scheme = None
    profile = arepo.get_profile(db, player.id)
    if profile and profile.grading_scheme_id:
        scheme = arepo.get_scheme(db, player.id, profile.grading_scheme_id)
    terms = sorted_terms(db, player.id)
    if scheme is None:
        return {"terms": [], "cgpa": None, "schemeId": None}
    entries = []
    term_results = []
    for term in terms:
        subjects = arepo.subjects_of_term(db, player.id, term.id)
        comps = {s.id: arepo.components_of_subject(db, player.id, s.id) for s in subjects}
        entries.append((term, subjects, comps))
        calc = grading.term_calculation(term, subjects, comps, scheme, has_snapshot=term.result_snapshot is not None)
        calc.pop("_calcs", None); calc.pop("_included", None)
        term_results.append(calc)
    cgpa = grading.compute_cgpa(entries, scheme)
    return {"terms": term_results, "cgpa": cgpa, "schemeId": scheme.id}
