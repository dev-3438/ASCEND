from __future__ import annotations

from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, IdMixin, TimestampMixin


class AppUser(IdMixin, TimestampMixin, Base):
    """Maps a Supabase Auth identity (token `sub`) to the application user.
    No passwords or auth secrets are ever stored here."""
    __tablename__ = "users"

    supabase_id: Mapped[str] = mapped_column(String(128), unique=True, index=True, nullable=False)
