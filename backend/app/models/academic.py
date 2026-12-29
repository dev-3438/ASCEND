from __future__ import annotations

from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from datetime import datetime

from sqlalchemy import DateTime

from app.models.base import JSONType, Base, IdMixin, TimestampMixin, utcnow


class EducationProfile(IdMixin, TimestampMixin, Base):
    __tablename__ = "education_profiles"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    education_level: Mapped[str] = mapped_column(String(30), nullable=False)
    institution_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    university_or_board: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    course_name: Mapped[str] = mapped_column(String(200), default="", nullable=False)
    degree_type: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    branch: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    admission_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    expected_graduation_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    current_academic_year: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    current_term_label: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    grading_scheme_id: Mapped[str] = mapped_column(String(80), default="", nullable=False)
    program_structure: Mapped[str] = mapped_column(String(20), default="semester", nullable=False)
    total_program_terms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    required_credits_total: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_program_duration: Mapped[str] = mapped_column(String(60), default="", nullable=False)


class GradingScheme(IdMixin, TimestampMixin, Base):
    """player_id NULL rows are shared presets; owned rows belong to one player."""
    __tablename__ = "grading_schemes"

    player_id: Mapped[str | None] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), nullable=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(500), default="", nullable=False)
    kind: Mapped[str] = mapped_column(String(20), default="grade-points", nullable=False)
    bands: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    rounding_decimals: Mapped[int] = mapped_column(Integer, default=2, nullable=False)
    rounding_mode: Mapped[str] = mapped_column(String(20), default="half-up", nullable=False)
    cgpa_to_percentage_multiplier: Mapped[float | None] = mapped_column(Float, nullable=True)
    cgpa_to_percentage_offset: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    rules: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    is_preset: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class AcademicTerm(IdMixin, TimestampMixin, Base):
    __tablename__ = "academic_terms"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    academic_year_label: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    term_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    start_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    end_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="ongoing", nullable=False)
    result_snapshot: Mapped[dict | None] = mapped_column(JSONType, nullable=True)


class AcademicSubject(IdMixin, TimestampMixin, Base):
    __tablename__ = "academic_subjects"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    term_id: Mapped[str] = mapped_column(String(80), ForeignKey("academic_terms.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    code: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    type: Mapped[str] = mapped_column(String(20), default="theory", nullable=False)
    credits: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="ongoing", nullable=False)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)
    is_repeat_attempt: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    marks_finalized: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class AssessmentComponent(IdMixin, TimestampMixin, Base):
    __tablename__ = "assessment_components"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    subject_id: Mapped[str] = mapped_column(String(80), ForeignKey("academic_subjects.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    kind: Mapped[str] = mapped_column(String(20), default="internal", nullable=False)
    max_marks: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    obtained_marks: Mapped[float | None] = mapped_column(Float, nullable=True)  # NULL = not entered, never zero
    weightage: Mapped[float | None] = mapped_column(Float, nullable=True)
    date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="entered", nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class AcademicResult(IdMixin, TimestampMixin, Base):
    """Immutable finalized calculation snapshot (one active row per term; a
    recalculation updates the snapshot explicitly and records history)."""
    __tablename__ = "academic_results"
    __table_args__ = (UniqueConstraint("player_id", "term_id", name="uq_result_player_term"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    term_id: Mapped[str] = mapped_column(String(80), ForeignKey("academic_terms.id", ondelete="CASCADE"), index=True, nullable=False)
    scheme_id: Mapped[str] = mapped_column(String(80), nullable=False)
    sgpa: Mapped[float | None] = mapped_column(Float, nullable=True)
    sgpa_raw: Mapped[float | None] = mapped_column(Float, nullable=True)
    percentage: Mapped[float | None] = mapped_column(Float, nullable=True)
    credits_earned: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    credits_attempted: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    credits_included: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    payload: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)


class AcademicHistoryEvent(IdMixin, Base):
    __tablename__ = "academic_history_events"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    description: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
