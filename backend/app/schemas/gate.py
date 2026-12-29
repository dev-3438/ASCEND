from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class GateProfileIn(OrmModel):
    exam_year: Optional[int] = Field(default=None, alias="examYear")
    paper: str = ""
    preparation_start_date: Optional[str] = Field(default=None, alias="preparationStartDate")
    target_score: Optional[float] = Field(default=None, alias="targetScore")
    target_rank: Optional[int] = Field(default=None, alias="targetRank")
    daily_study_goal_minutes: Optional[int] = Field(default=None, alias="dailyStudyGoalMinutes")
    weekly_study_goal_minutes: Optional[int] = Field(default=None, alias="weeklyStudyGoalMinutes")
    syllabus_rule: str = Field(default="assessed-only", alias="syllabusRule")


class GateProfileOut(GateProfileIn):
    id: str
    player_id: str = Field(alias="playerId")


class GateSubjectIn(OrmModel):
    id: Optional[str] = None
    name: str = Field(min_length=1)
    code: str = ""
    paper: str = ""
    description: str = ""


class GateSubjectOut(GateSubjectIn):
    id: str
    player_id: str = Field(alias="playerId")


class GateTopicIn(OrmModel):
    id: Optional[str] = None
    subject_id: str = Field(alias="subjectId")
    name: str = Field(min_length=1)
    description: str = ""
    priority: str = "medium"
    status: str = "not-started"
    estimated_hours: float = Field(default=0.0, alias="estimatedHours")
    actual_hours: float = Field(default=0.0, alias="actualHours")
    notes: str = ""
    completion_date: Optional[str] = Field(default=None, alias="completionDate")


class GateTopicOut(GateTopicIn):
    id: str
    player_id: str = Field(alias="playerId")


class LectureIn(OrmModel):
    id: Optional[str] = None
    subject_id: str = Field(alias="subjectId")
    topic_id: Optional[str] = Field(default=None, alias="topicId")
    title: str = Field(min_length=1)
    instructor: str = ""
    duration_minutes: int = Field(default=0, alias="durationMinutes")
    date: str
    status: str = "planned"
    notes: str = ""


class LectureOut(LectureIn):
    id: str
    player_id: str = Field(alias="playerId")


class DppIn(OrmModel):
    id: Optional[str] = None
    subject_id: str = Field(alias="subjectId")
    topic_id: Optional[str] = Field(default=None, alias="topicId")
    date: str
    attempted: int = 0
    correct: int = 0
    incorrect: int = 0
    unattempted: int = 0
    notes: str = ""


class DppOut(DppIn):
    id: str
    player_id: str = Field(alias="playerId")


class PyqIn(OrmModel):
    id: Optional[str] = None
    year: int
    subject_id: str = Field(alias="subjectId")
    topic_id: Optional[str] = Field(default=None, alias="topicId")
    date: str
    attempted: int = 0
    correct: int = 0
    incorrect: int = 0
    difficulty: str = "mixed"
    notes: str = ""


class PyqOut(PyqIn):
    id: str
    player_id: str = Field(alias="playerId")


class MockIn(OrmModel):
    id: Optional[str] = None
    name: str = Field(min_length=1)
    date: str
    total_marks: float = Field(alias="totalMarks")
    marks_obtained: float = Field(alias="marksObtained")
    attempted: int = 0
    correct: int = 0
    incorrect: int = 0
    unattempted: int = 0
    duration_minutes: int = Field(default=0, alias="durationMinutes")
    notes: str = ""


class MockOut(MockIn):
    id: str
    player_id: str = Field(alias="playerId")


class RevisionIn(OrmModel):
    id: Optional[str] = None
    topic_id: str = Field(alias="topicId")
    revision_number: int = Field(default=1, alias="revisionNumber")
    date: str
    duration_minutes: int = Field(default=0, alias="durationMinutes")
    confidence: Optional[float] = None
    notes: str = ""


class RevisionOut(RevisionIn):
    id: str
    player_id: str = Field(alias="playerId")
