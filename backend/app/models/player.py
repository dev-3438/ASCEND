from __future__ import annotations

from sqlalchemy import Boolean, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from datetime import datetime

from sqlalchemy import DateTime

from app.models.base import JSONType, Base, IdMixin, TimestampMixin, utcnow


class PlayerProfile(IdMixin, TimestampMixin, Base):
    __tablename__ = "player_profiles"

    user_id: Mapped[str] = mapped_column(String(80), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    username: Mapped[str] = mapped_column(String(40), unique=True, index=True, nullable=False)
    avatar_id: Mapped[str] = mapped_column(String(40), default="avatar-1", nullable=False)
    education_level: Mapped[str] = mapped_column(String(30), default="undergraduate", nullable=False)
    institution_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    timezone: Mapped[str] = mapped_column(String(60), default="UTC", nullable=False)
    preferred_theme: Mapped[str] = mapped_column(String(20), default="system", nullable=False)

    settings = relationship("PlayerSettings", back_populates="player", cascade="all, delete-orphan", uselist=False)


class PlayerSettings(Base):
    __tablename__ = "player_settings"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), primary_key=True)
    enabled_paths: Mapped[list] = mapped_column(JSONType, default=lambda: ["academics", "dsa", "gate", "achievements"], nullable=False)
    notification_preferences: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
    reduced_motion: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    week_start_day: Mapped[int] = mapped_column(Integer, default=1, nullable=False)  # ISO weekday Mon=1
    timezone: Mapped[str] = mapped_column(String(60), default="UTC", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    player = relationship("PlayerProfile", back_populates="settings")
