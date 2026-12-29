from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import JSONType, Base, IdMixin, TimestampMixin, utcnow


class DsaProblem(IdMixin, TimestampMixin, Base):
    __tablename__ = "dsa_problems"
    __table_args__ = (UniqueConstraint("player_id", "platform", "title", name="uq_dsa_problem_player_platform_title"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    platform: Mapped[str] = mapped_column(String(80), nullable=False)
    url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    difficulty: Mapped[str] = mapped_column(String(10), nullable=False)
    topic: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    subtopic: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    date_solved: Mapped[str | None] = mapped_column(String(10), nullable=True)
    time_taken_minutes: Mapped[float | None] = mapped_column(Float, nullable=True)
    notes: Mapped[str] = mapped_column(String(4000), default="", nullable=False)
    solution_reference: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    status: Mapped[str] = mapped_column(String(12), default="attempted", nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    revision_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class DsaContest(IdMixin, TimestampMixin, Base):
    __tablename__ = "dsa_contests"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    platform: Mapped[str] = mapped_column(String(80), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    problems_attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    problems_solved: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    rank: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rating_before: Mapped[float | None] = mapped_column(Float, nullable=True)
    rating_after: Mapped[float | None] = mapped_column(Float, nullable=True)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class DsaPracticeSession(IdMixin, TimestampMixin, Base):
    __tablename__ = "dsa_practice_sessions"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    topics_practiced: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    problems_attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    problems_solved: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    notes: Mapped[str] = mapped_column(String(2000), default="", nullable=False)


class DsaHistoryEvent(IdMixin, Base):
    __tablename__ = "dsa_history_events"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    description: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
