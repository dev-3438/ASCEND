from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class PlayerCreate(OrmModel):
    username: str = Field(min_length=3, max_length=40)
    avatar_id: str = Field(default="avatar-1", alias="avatarId")
    education_level: str = Field(default="undergraduate", alias="educationLevel")
    institution_name: Optional[str] = Field(default=None, alias="institutionName")
    timezone: str = "UTC"
    preferred_theme: str = Field(default="system", alias="preferredTheme")


class PlayerUpdate(OrmModel):
    username: Optional[str] = Field(default=None, min_length=3, max_length=40)
    avatar_id: Optional[str] = Field(default=None, alias="avatarId")
    education_level: Optional[str] = Field(default=None, alias="educationLevel")
    institution_name: Optional[str] = Field(default=None, alias="institutionName")
    timezone: Optional[str] = None
    preferred_theme: Optional[str] = Field(default=None, alias="preferredTheme")


class PlayerOut(OrmModel):
    id: str
    username: str
    avatar_id: str = Field(alias="avatarId")
    education_level: str = Field(alias="educationLevel")
    institution_name: Optional[str] = Field(default=None, alias="institutionName")
    timezone: str
    preferred_theme: str = Field(alias="preferredTheme")


class SettingsOut(OrmModel):
    player_id: str = Field(alias="playerId")
    enabled_paths: list[str] = Field(alias="enabledPaths")
    notification_preferences: dict = Field(alias="notificationPreferences")
    reduced_motion: bool = Field(alias="reducedMotion")
    week_start_day: int = Field(alias="weekStartDay")
    timezone: str


class SettingsUpdate(OrmModel):
    enabled_paths: Optional[list[str]] = Field(default=None, alias="enabledPaths")
    notification_preferences: Optional[dict] = Field(default=None, alias="notificationPreferences")
    reduced_motion: Optional[bool] = Field(default=None, alias="reducedMotion")
    week_start_day: Optional[int] = Field(default=None, alias="weekStartDay")
    timezone: Optional[str] = None
