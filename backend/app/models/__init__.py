"""Importing this package registers every model on Base.metadata."""
from app.models.base import Base  # noqa: F401
from app.models.user import AppUser  # noqa: F401
from app.models.player import PlayerProfile, PlayerSettings  # noqa: F401
from app.models.academic import (  # noqa: F401
    AcademicHistoryEvent, AcademicResult, AcademicSubject, AcademicTerm,
    AssessmentComponent, EducationProfile, GradingScheme,
)
from app.models.dsa import DsaContest, DsaHistoryEvent, DsaPracticeSession, DsaProblem  # noqa: F401
from app.models.gate import (  # noqa: F401
    GateDppSession, GateHistoryEvent, GateLecture, GateMockTest, GateProfile,
    GatePyqSession, GateRevision, GateSubject, GateTopic,
)
from app.models.achievement import (  # noqa: F401
    AchievementDefinition, AchievementHistoryEvent, AchievementRecord,
    EvidenceFile, PlayerAchievementUnlock, PlayerMilestoneUnlock,
)
from app.models.quest import QuestContribution, QuestInstance  # noqa: F401
from app.models.progression import PlayerCounter, PlayerStreak, XpTransaction  # noqa: F401
from app.models.notification import Notification  # noqa: F401
from app.models.activity_event import ActivityEvent  # noqa: F401
from app.models.sync import MigrationBatch, SyncOp, Tombstone  # noqa: F401
