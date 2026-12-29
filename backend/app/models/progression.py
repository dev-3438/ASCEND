from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import JSONType, Base, IdMixin, TimestampMixin, utcnow


class XpTransaction(IdMixin, Base):
    """Immutable XP ledger. Corrections are compensating rows; rows are never
    edited or deleted (status flips to 'reversed' when compensated)."""
    __tablename__ = "xp_transactions"
    __table_args__ = (
        UniqueConstraint("player_id", "idempotency_key", name="uq_xp_player_idempotency"),
    )

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    activity_id: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(220), nullable=False)
    path: Mapped[str | None] = mapped_column(String(20), nullable=True, index=True)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)  # signed; reversals negative
    tx_type: Mapped[str] = mapped_column(String(12), nullable=False)  # earned | reversal
    reverses_tx_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="posted", nullable=False)
    source_type: Mapped[str] = mapped_column(String(40), nullable=False)
    source_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    title: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    description: Mapped[str] = mapped_column(String(1000), default="", nullable=False)
    metadata_json: Mapped[dict | None] = mapped_column("metadata", JSONType, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class PlayerCounter(Base):
    __tablename__ = "player_counters"
    __table_args__ = (UniqueConstraint("player_id", "key", name="uq_counter_player_key"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=lambda: __import__("uuid").uuid4().hex)
    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    key: Mapped[str] = mapped_column(String(60), nullable=False)
    value: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


class PlayerStreak(Base):
    __tablename__ = "player_streaks"

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), primary_key=True)
    current_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    longest_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_active_date: Mapped[str | None] = mapped_column(String(10), nullable=True)  # YYYY-MM-DD in player tz
    active_days: Mapped[list] = mapped_column(JSONType, default=list, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
