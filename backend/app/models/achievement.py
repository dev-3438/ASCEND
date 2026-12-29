from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import JSONType, Base, IdMixin, TimestampMixin, utcnow


class AchievementRecord(IdMixin, TimestampMixin, Base):
    """A user's own real-world achievement record (self-reported by default;
    evidence upload moves it to evidence-attached, never self-verified)."""
    __tablename__ = "achievement_records"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str] = mapped_column(String(4000), default="", nullable=False)
    date_achieved: Mapped[str] = mapped_column(String(10), nullable=False)
    organization: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    issuing_institution: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    evidence_type: Mapped[str] = mapped_column(String(20), default="none", nullable=False)
    evidence_reference: Mapped[str] = mapped_column(String(2000), default="", nullable=False)
    external_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    notes: Mapped[str] = mapped_column(String(4000), default="", nullable=False)
    verification_status: Mapped[str] = mapped_column(String(24), default="self-reported", nullable=False)
    rarity: Mapped[str] = mapped_column(String(12), default="common", nullable=False)
    reward_kind: Mapped[str] = mapped_column(String(24), nullable=False)
    xp_reward_amount: Mapped[int] = mapped_column(Integer, nullable=False)


class AchievementDefinition(Base):
    """Centrally managed system achievement definitions (seeded from catalog)."""
    __tablename__ = "achievement_definitions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    category: Mapped[str] = mapped_column(String(30), nullable=False)
    rarity: Mapped[str] = mapped_column(String(12), nullable=False)
    icon: Mapped[str] = mapped_column(String(40), default="", nullable=False)
    condition: Mapped[dict] = mapped_column(JSONType, nullable=False)
    path_id: Mapped[str | None] = mapped_column(String(20), nullable=True)
    reward_xp: Mapped[int] = mapped_column(Integer, nullable=False)
    hidden: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)


class PlayerAchievementUnlock(IdMixin, Base):
    __tablename__ = "player_achievement_unlocks"
    __table_args__ = (UniqueConstraint("player_id", "definition_id", name="uq_unlock_player_definition"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    definition_id: Mapped[str] = mapped_column(String(80), ForeignKey("achievement_definitions.id", ondelete="CASCADE"), index=True, nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    verification_status: Mapped[str] = mapped_column(String(24), default="verified", nullable=False)


class PlayerMilestoneUnlock(IdMixin, Base):
    __tablename__ = "player_milestone_unlocks"
    __table_args__ = (UniqueConstraint("player_id", "milestone_id", name="uq_milestone_player_id"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    milestone_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class EvidenceFile(IdMixin, TimestampMixin, Base):
    """Private evidence object reference. Binary content lives in Supabase
    Storage (private bucket); only the storage path is stored here."""
    __tablename__ = "evidence_files"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    achievement_id: Mapped[str] = mapped_column(String(80), ForeignKey("achievement_records.id", ondelete="CASCADE"), index=True, nullable=False)
    storage_path: Mapped[str] = mapped_column(String(500), unique=True, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="pending", nullable=False)


class AchievementHistoryEvent(IdMixin, Base):
    __tablename__ = "achievement_history_events"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    description: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    entity_type: Mapped[str] = mapped_column(String(20), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
