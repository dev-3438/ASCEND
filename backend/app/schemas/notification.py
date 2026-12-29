from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class NotificationOut(OrmModel):
    id: str
    player_id: str = Field(alias="playerId")
    type: str
    category: str
    title: str
    description: str
    read: bool
    related_path: Optional[str] = Field(default=None, alias="relatedPath")
    related_quest_id: Optional[str] = Field(default=None, alias="relatedQuestId")
    related_achievement_id: Optional[str] = Field(default=None, alias="relatedAchievementId")
    route: Optional[str] = None
    created_at: str = Field(alias="createdAt")
