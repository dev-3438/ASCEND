from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class LevelProgressOut(OrmModel):
    level: int
    total_xp: int = Field(alias="totalXP")
    current_level_xp: int = Field(alias="currentLevelXP")
    xp_to_next_level: int = Field(alias="xpToNextLevel")
    remaining_xp: int = Field(alias="remainingXP")
    progress_ratio: float = Field(alias="progressRatio")


class RankOut(OrmModel):
    tier: str
    label: str
    title: str
    min_level: int = Field(alias="minLevel")
    max_level: Optional[int] = Field(default=None, alias="maxLevel")
    next_tier: Optional[str] = Field(default=None, alias="nextTier")
    levels_to_next_rank: Optional[int] = Field(default=None, alias="levelsToNextRank")


class PathSummaryOut(OrmModel):
    path: str
    enabled: bool
    progress: LevelProgressOut


class ProgressionSummaryOut(OrmModel):
    player_id: str = Field(alias="playerId")
    global_xp: int = Field(alias="globalXP")
    global_progress: LevelProgressOut = Field(alias="globalProgress")
    rank: RankOut
    paths: list[PathSummaryOut]
    current_streak: int = Field(alias="currentStreak")
    longest_streak: int = Field(alias="longestStreak")
    total_activities: int = Field(alias="totalActivities")


class LedgerEntryOut(OrmModel):
    id: str
    activity_id: str = Field(alias="activityId")
    title: str
    description: str
    path: Optional[str]
    amount: int
    tx_type: str = Field(alias="type")
    status: str
    source_type: str = Field(alias="sourceType")
    created_at: str = Field(alias="createdAt")


class CompleteActivityRequest(OrmModel):
    """Server-computed completion of a catalog activity (never client XP amounts)."""
    template_id: str = Field(alias="templateId")
    activity_id: str = Field(alias="activityId")
    occurred_at: Optional[str] = Field(default=None, alias="occurredAt")
    metadata: Optional[dict] = None
