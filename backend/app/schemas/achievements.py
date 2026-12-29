from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class AchievementRecordIn(OrmModel):
    """verificationStatus is deliberately NOT an input: the server derives it
    (self-reported on create; evidence-attached only after a verified upload;
    'verified' is never settable by the owning user)."""
    id: Optional[str] = None
    title: str = Field(min_length=1, max_length=300)
    category: str = Field(min_length=1, max_length=80)
    description: str = ""
    date_achieved: str = Field(alias="dateAchieved")
    organization: str = ""
    issuing_institution: str = Field(default="", alias="issuingInstitution")
    evidence_type: str = Field(default="none", alias="evidenceType")
    evidence_reference: str = Field(default="", alias="evidenceReference")
    external_url: Optional[str] = Field(default=None, alias="externalUrl")
    notes: str = ""
    rarity: str = "common"
    reward_kind: str = Field(alias="rewardKind")


class AchievementRecordOut(AchievementRecordIn):
    id: str
    player_id: str = Field(alias="playerId")
    verification_status: str = Field(alias="verificationStatus")
    xp_reward_amount: int = Field(alias="xpRewardAmount")


class SystemAchievementOut(OrmModel):
    id: str
    name: str
    description: str
    category: str
    rarity: str
    icon: str
    condition: dict
    path_id: Optional[str] = Field(default=None, alias="pathId")
    reward_xp: int = Field(alias="rewardXP")
    hidden: bool
    display_order: int = Field(alias="displayOrder")
    unlocked: bool = False
    unlocked_at: Optional[str] = Field(default=None, alias="unlockedAt")


class EvidenceInitiateIn(OrmModel):
    filename: str = Field(min_length=1, max_length=200)
    mime_type: str = Field(alias="mimeType")
    size_bytes: int = Field(alias="sizeBytes")


class EvidenceInitiateOut(OrmModel):
    evidence_id: str = Field(alias="evidenceId")
    storage_path: str = Field(alias="storagePath")
    upload_url: str = Field(alias="uploadUrl")
    expires_in: int = Field(alias="expiresIn")
