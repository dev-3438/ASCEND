from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.base import new_id
from app.models.notification import Notification
from app.models.player import PlayerProfile, PlayerSettings

TYPE_CATEGORY = {
    "xp-earned": "xp",
    "quest-completed": "quest",
    "quest-expired": "quest",
    "achievement-unlocked": "achievement",
    "level-up": "level",
    "rank-up": "level",
    "streak-milestone": "streak",
    "milestone-unlocked": "milestone",
    "system": "system",
}


def create(db: Session, player: PlayerProfile, *, type: str, title: str, description: str = "",
           related_path: str | None = None, related_quest_id: str | None = None,
           related_achievement_id: str | None = None, route: str | None = None) -> Notification | None:
    category = TYPE_CATEGORY.get(type, "system")
    settings = db.get(PlayerSettings, player.id)
    prefs = (settings.notification_preferences or {}) if settings else {}
    if prefs.get(category, True) is False:
        return None
    n = Notification(
        id=new_id(), player_id=player.id, type=type, category=category,
        title=title, description=description, related_path=related_path,
        related_quest_id=related_quest_id, related_achievement_id=related_achievement_id,
        route=route,
    )
    db.add(n)
    db.flush()
    return n
