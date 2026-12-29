from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import JSONType, Base, utcnow


class ActivityEvent(Base):
    """Persistent activity event. Processed once per player; the source_key
    unique constraint makes ingestion idempotent even under retries."""
    __tablename__ = "activity_events"
    __table_args__ = (
        UniqueConstraint("player_id", "source_key", name="uq_event_player_source_key"),
    )

    id: Mapped[str] = mapped_column(String(80), primary_key=True)          # client event id
    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), primary_key=True, index=True)
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    source: Mapped[str] = mapped_column(String(20), nullable=False)
    source_activity_id: Mapped[str] = mapped_column(String(200), nullable=False)
    source_key: Mapped[str] = mapped_column(String(260), nullable=False)    # f"{type}:{source_activity_id}"
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    local_date: Mapped[date] = mapped_column(Date, nullable=False)           # server-derived in player tz
    metadata_json: Mapped[dict] = mapped_column("metadata", JSONType, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(String(12), default="pending", nullable=False)  # pending|processed|failed
    schema_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    error: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    import_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
