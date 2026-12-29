from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin, utcnow


class GateProfile(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_profiles"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    exam_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    paper: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    preparation_start_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    target_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    target_rank: Mapped[int | None] = mapped_column(Integer, nullable=True)
    daily_study_goal_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    weekly_study_goal_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    syllabus_rule: Mapped[str] = mapped_column(String(20), default="assessed-only", nullable=False)


class GateSubject(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_subjects"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    code: Mapped[str] = mapped_column(String(60), default="", nullable=False)
    paper: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    description: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class GateTopic(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_topics"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    subject_id: Mapped[str] = mapped_column(String(80), ForeignKey("gate_subjects.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(String(2000), default="", nullable=False)
    priority: Mapped[str] = mapped_column(String(10), default="medium", nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="not-started", nullable=False)
    estimated_hours: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    actual_hours: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    notes: Mapped[str] = mapped_column(String(4000), default="", nullable=False)
    completion_date: Mapped[str | None] = mapped_column(String(10), nullable=True)


class GateLecture(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_lectures"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    subject_id: Mapped[str] = mapped_column(String(80), ForeignKey("gate_subjects.id", ondelete="CASCADE"), index=True, nullable=False)
    topic_id: Mapped[str | None] = mapped_column(String(80), ForeignKey("gate_topics.id", ondelete="SET NULL"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    instructor: Mapped[str] = mapped_column(String(160), default="", nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[str] = mapped_column(String(12), default="planned", nullable=False)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class GateDppSession(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_dpp_sessions"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    subject_id: Mapped[str] = mapped_column(String(80), ForeignKey("gate_subjects.id", ondelete="CASCADE"), index=True, nullable=False)
    topic_id: Mapped[str | None] = mapped_column(String(80), ForeignKey("gate_topics.id", ondelete="SET NULL"), nullable=True)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unattempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class GatePyqSession(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_pyq_sessions"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    subject_id: Mapped[str] = mapped_column(String(80), ForeignKey("gate_subjects.id", ondelete="CASCADE"), index=True, nullable=False)
    topic_id: Mapped[str | None] = mapped_column(String(80), ForeignKey("gate_topics.id", ondelete="SET NULL"), nullable=True)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    difficulty: Mapped[str] = mapped_column(String(10), default="mixed", nullable=False)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class GateMockTest(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_mock_tests"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    total_marks: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    marks_obtained: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unattempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class GateRevision(IdMixin, TimestampMixin, Base):
    __tablename__ = "gate_revisions"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    topic_id: Mapped[str] = mapped_column(String(80), ForeignKey("gate_topics.id", ondelete="CASCADE"), index=True, nullable=False)
    revision_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class GateHistoryEvent(IdMixin, Base):
    __tablename__ = "gate_history_events"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    description: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
