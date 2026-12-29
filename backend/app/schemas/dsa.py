from __future__ import annotations

from typing import Optional

from pydantic import Field

from app.schemas.common import OrmModel


class ProblemIn(OrmModel):
    id: Optional[str] = None
    title: str = Field(min_length=1, max_length=300)
    platform: str = Field(min_length=1, max_length=80)
    url: Optional[str] = None
    difficulty: str = Field(pattern="^(easy|medium|hard)$")
    topic: str = ""
    subtopic: str = ""
    date_solved: Optional[str] = Field(default=None, alias="dateSolved")
    time_taken_minutes: Optional[float] = Field(default=None, alias="timeTakenMinutes")
    notes: str = ""
    solution_reference: str = Field(default="", alias="solutionReference")
    status: str = Field(default="attempted", pattern="^(attempted|solved|revisited|unsolved)$")
    attempts: int = 1


class ProblemOut(ProblemIn):
    id: str
    player_id: str = Field(alias="playerId")
    revision_count: int = Field(default=0, alias="revisionCount")


class ContestIn(OrmModel):
    id: Optional[str] = None
    name: str = Field(min_length=1)
    platform: str = Field(min_length=1)
    date: str
    problems_attempted: int = Field(default=0, alias="problemsAttempted")
    problems_solved: int = Field(default=0, alias="problemsSolved")
    rank: Optional[int] = None
    rating_before: Optional[float] = Field(default=None, alias="ratingBefore")
    rating_after: Optional[float] = Field(default=None, alias="ratingAfter")
    notes: str = ""


class ContestOut(ContestIn):
    id: str
    player_id: str = Field(alias="playerId")


class SessionIn(OrmModel):
    id: Optional[str] = None
    date: str
    duration_minutes: int = Field(alias="durationMinutes")
    topics_practiced: list[str] = Field(default_factory=list, alias="topicsPracticed")
    problems_attempted: int = Field(alias="problemsAttempted")
    problems_solved: int = Field(alias="problemsSolved")
    notes: str = ""


class SessionOut(SessionIn):
    id: str
    player_id: str = Field(alias="playerId")


class RevisionRequest(OrmModel):
    pass
