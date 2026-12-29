from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import JSONType, Base, IdMixin, TimestampMixin


class QuestInstance(IdMixin, TimestampMixin, Base):
    __tablename__ = "quest_instances"
    __table_args__ = (UniqueConstraint("player_id", "generation_key", name="uq_quest_player_generation_key"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    description: Mapped[str] = mapped_column(String(2000), default="", nullable=False)
    category: Mapped[str] = mapped_column(String(16), nullable=False)
    path_id: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    objective_type: Mapped[str] = mapped_column(String(36), nullable=False)
    objective_filter: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    target: Mapped[int] = mapped_column(Integer, nullable=False)
    current: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    xp_reward: Mapped[int] = mapped_column(Integer, nullable=False)
    difficulty: Mapped[str] = mapped_column(String(10), default="easy", nullable=False)
    status: Mapped[str] = mapped_column(String(12), default="AVAILABLE", index=True, nullable=False)
    start_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    expiration_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completion_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    claim_date: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    repeatability: Mapped[str] = mapped_column(String(12), default="once", nullable=False)
    is_system_generated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    reward_claimed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    generation_key: Mapped[str | None] = mapped_column(String(120), nullable=True)
    paused: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    metadata_json: Mapped[dict | None] = mapped_column("metadata", JSONType, nullable=True)
    schema_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)


class QuestContribution(Base):
    __tablename__ = "quest_contributions"
    __table_args__ = (UniqueConstraint("quest_id", "source_activity_id", name="uq_contribution_quest_source"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=lambda: __import__("uuid").uuid4().hex)
    quest_id: Mapped[str] = mapped_column(String(80), ForeignKey("quest_instances.id", ondelete="CASCADE"), index=True, nullable=False)
    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    source_activity_id: Mapped[str] = mapped_column(String(160), nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
