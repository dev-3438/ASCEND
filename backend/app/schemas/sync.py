from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class SyncOpIn(OrmModel):
    op_id: str = Field(alias="opId")
    entity_type: str = Field(alias="entityType")
    operation: str = Field(pattern="^(upsert|delete|event|claim|read|unread)$")
    entity_id: Optional[str] = Field(default=None, alias="entityId")
    payload: dict = Field(default_factory=dict)
    client_created_at: Optional[str] = Field(default=None, alias="clientCreatedAt")
    client_version: Optional[str] = Field(default=None, alias="clientVersion")


class SyncPushRequest(OrmModel):
    operations: list[SyncOpIn] = Field(min_length=1, max_length=500)


class SyncOpResult(OrmModel):
    op_id: str = Field(alias="opId")
    status: str  # applied | rejected | duplicate
    entity_type: str = Field(alias="entityType")
    entity_id: Optional[str] = Field(default=None, alias="entityId")
    error: Optional[str] = None
    result: Optional[dict] = None


class SyncPushResponse(OrmModel):
    results: list[SyncOpResult]
    applied: int
    rejected: int
    duplicates: int


class SyncPullResponse(OrmModel):
    cursor: str
    changes: dict[str, list[dict]]
    tombstones: list[dict] = Field(default_factory=list)
    progression_summary: Optional[dict] = Field(default=None, alias="progressionSummary")
    unread_notifications: int = Field(alias="unreadNotifications")


class MigrateRequest(OrmModel):
    batch_id: str = Field(alias="batchId")
    # Namespaces keyed like the client's AsyncStorage snapshots:
    # { progression?, academics?, dsa?, gate?, achievements?, quests?, notifications?, gamification? }
    payload: dict = Field(default_factory=dict)


class EventIn(OrmModel):
    """Client-submittable gamification event. Only non-XP-authoritative types
    are accepted (CUSTOM_VALIDATED_OBJECTIVE); all XP-bearing activities go
    through domain endpoints where the server computes rewards."""
    id: str
    type: str
    source: str
    source_activity_id: str = Field(alias="sourceActivityId")
    timestamp: str
    metadata: dict = Field(default_factory=dict)
    schema_version: int = Field(default=1, alias="schemaVersion")
