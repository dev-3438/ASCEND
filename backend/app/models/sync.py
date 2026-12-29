from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import JSONType, Base, IdMixin, TimestampMixin, utcnow


class SyncOp(IdMixin, TimestampMixin, Base):
    """One client push operation. Replays return the stored result (idempotent)."""
    __tablename__ = "sync_ops"
    __table_args__ = (UniqueConstraint("player_id", "op_id", name="uq_syncop_player_op"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    op_id: Mapped[str] = mapped_column(String(120), nullable=False)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    operation: Mapped[str] = mapped_column(String(12), nullable=False)
    entity_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    status: Mapped[str] = mapped_column(String(16), default="applied", nullable=False)  # applied|rejected|duplicate
    result: Mapped[dict | None] = mapped_column(JSONType, nullable=True)
    error: Mapped[str | None] = mapped_column(String(1000), nullable=True)


class Tombstone(IdMixin, Base):
    __tablename__ = "tombstones"
    __table_args__ = (UniqueConstraint("player_id", "entity_type", "entity_id", name="uq_tombstone_player_entity"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    entity_type: Mapped[str] = mapped_column(String(40), nullable=False)
    entity_id: Mapped[str] = mapped_column(String(80), nullable=False)
    deleted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class MigrationBatch(IdMixin, TimestampMixin, Base):
    __tablename__ = "migration_batches"
    __table_args__ = (UniqueConstraint("player_id", "client_batch_id", name="uq_migration_player_batch"),)

    player_id: Mapped[str] = mapped_column(String(80), ForeignKey("player_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    client_batch_id: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(16), default="completed", nullable=False)
    report: Mapped[dict] = mapped_column(JSONType, default=dict, nullable=False)
