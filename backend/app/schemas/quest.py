from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class PersonalQuestCreate(OrmModel):
    title: str = Field(min_length=1, max_length=300)
    description: str = ""
    objective_type: str = Field(alias="objectiveType")
    objective_filter: Optional[dict] = Field(default=None, alias="objectiveFilter")
    target: int = Field(ge=1, le=100000)
    difficulty: str = Field(default="easy", pattern="^(easy|medium|hard)$")
    path_id: Optional[str] = Field(default=None, alias="pathId")


class PersonalQuestUpdate(OrmModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=300)
    description: Optional[str] = None
    objective_type: Optional[str] = Field(default=None, alias="objectiveType")
    objective_filter: Optional[dict] = Field(default=None, alias="objectiveFilter")
    target: Optional[int] = Field(default=None, ge=1, le=100000)
    difficulty: Optional[str] = Field(default=None, alias="difficulty")
    path_id: Optional[str] = Field(default=None, alias="pathId")


class QuestOut(OrmModel):
    id: str
    player_id: str = Field(alias="playerId")
    title: str
    description: str
    category: str
    path_id: Optional[str] = Field(default=None, alias="pathId")
    objective_type: str = Field(alias="objectiveType")
    objective_filter: Optional[dict] = Field(default=None, alias="objectiveFilter")
    target: int
    current: int
    xp_reward: int = Field(alias="xpReward")
    difficulty: str
    status: str
    created_at: str = Field(alias="createdAt")
    start_date: str = Field(alias="startDate")
    expiration_date: Optional[str] = Field(default=None, alias="expirationDate")
    completion_date: Optional[str] = Field(default=None, alias="completionDate")
    claim_date: Optional[str] = Field(default=None, alias="claimDate")
    repeatability: str
    is_system_generated: bool = Field(alias="isSystemGenerated")
    reward_claimed: bool = Field(alias="rewardClaimed")
    contributions: list[dict] = Field(default_factory=list)
    generation_key: Optional[str] = Field(default=None, alias="generationKey")
    paused: bool = False


class ClaimOut(OrmModel):
    quest: QuestOut
    xp_awarded: int = Field(alias="xpAwarded")
    transaction_id: str = Field(alias="transactionId")
    duplicate: bool = False
