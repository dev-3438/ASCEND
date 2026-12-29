"""Quest engine (server authoritative): generation, matching, progress,
personal-quest rules, and claims. Client-supplied progress/rewards are never
trusted — progress derives from validated events/awards, rewards from the
stored quest definition via the progression ledger."""
from __future__ import annotations

from datetime import datetime, time, timedelta, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.catalog import (
    DAILY_TEMPLATES, EVENT_OBJECTIVE, MILESTONE_QUEST_TEMPLATES,
    PERSONAL_QUEST_REWARDS, WEEKLY_TEMPLATES,
)
from app.core.exceptions import AppError, conflict, not_found, validation
from app.models.base import new_id, utcnow
from app.models.player import PlayerProfile, PlayerSettings
from app.models.quest import QuestContribution, QuestInstance
from app.repositories import progression_repository as prepo
from app.services import achievement_service, notification_service, progression_service, streak_service

OBJECTIVE_TYPES = {
    "COUNT_ACTIVITIES", "COMPLETE_STUDY_SESSIONS", "SOLVE_DSA_PROBLEMS", "COMPLETE_SUBJECTS",
    "COMPLETE_TOPICS", "COMPLETE_LECTURES", "COMPLETE_DPP", "SOLVE_PYQ", "COMPLETE_MOCK_TESTS",
    "ADD_ACHIEVEMENTS", "EARN_XP", "REACH_LEVEL", "REACH_STREAK", "CUSTOM_VALIDATED_OBJECTIVE",
}
MAX_ACTIVE_PERSONAL = 3
ACTIVE_PERSONAL_STATUSES = ("AVAILABLE", "ACTIVE", "COMPLETED")


def kind_for_event(ev_type: str) -> str | None:
    return {
        "ACADEMIC_SUBJECT_CREATED": "subject-created",
        "ACADEMIC_MARKS_FINALIZED": "marks-finalized",
        "DSA_PRACTICE_SESSION_COMPLETED": "dsa-session",
        "STUDY_SESSION_COMPLETED": "study-session",
        "GATE_REVISION_COMPLETED": "revision",
        "GATE_TOPIC_LEARNING_STARTED": "topic-learning",
    }.get(ev_type)


def _enabled_paths(db: Session, player: PlayerProfile) -> list[str]:
    settings = db.get(PlayerSettings, player.id)
    if settings and settings.enabled_paths:
        return [p for p in settings.enabled_paths if p in progression_service.PATHS]
    return list(progression_service.PATHS)


# ---------------------------------------------------------------- matching

def event_matches(quest: QuestInstance, ev_type: str, source: str, metadata: dict) -> tuple[bool, int]:
    """Mirror of the client's eventMatchesQuest (path guard, paused, filters)."""
    if ev_type == "ACTIVITY_REVERSED":
        return False, 0
    if quest.path_id and source != quest.path_id:
        return False, 0
    if quest.paused:
        return False, 0
    if quest.objective_type in ("REACH_LEVEL", "REACH_STREAK"):
        return False, 0
    filt = quest.objective_filter or {}
    mapped = EVENT_OBJECTIVE.get(ev_type)
    if quest.objective_type == "COUNT_ACTIVITIES":
        kind = filt.get("kind")
        if kind:
            return (metadata.get("kind") == kind or kind_for_event(ev_type) == kind), 1
        return mapped is None, 1
    if mapped != quest.objective_type:
        return False, 0
    if filt.get("difficulty") and metadata.get("difficulty") != filt.get("difficulty"):
        return False, 0
    if filt.get("scope") and metadata.get("scope") != filt.get("scope"):
        return False, 0
    if filt.get("kind") and metadata.get("kind") != filt.get("kind") and kind_for_event(ev_type) != filt.get("kind"):
        return False, 0
    if ev_type == "GATE_PYQ_COMPLETED":
        attempted = int(metadata.get("attempted") or 0)
        return True, (attempted if attempted > 0 else 1)
    if ev_type == "XP_EARNED":
        xp = int(metadata.get("xpAmount") or 0)
        return xp > 0, xp
    return True, 1


def _complete_if_ready(db: Session, player: PlayerProfile, quest: QuestInstance) -> bool:
    if quest.current >= quest.target and quest.status in ("AVAILABLE", "ACTIVE"):
        quest.status = "COMPLETED"
        quest.completion_date = utcnow()
        notification_service.create(
            db, player, type="quest-completed", title="Quest complete",
            description=f"\u201c{quest.title}\u201d is ready to claim (+{quest.xp_reward} XP).",
            related_path=quest.path_id, related_quest_id=quest.id, route="/(tabs)/quests",
        )
        return True
    return False


def apply_event_to_quests(db: Session, player: PlayerProfile, *, ev_type: str, source: str,
                          source_activity_id: str, metadata: dict) -> list[str]:
    completed: list[str] = []
    quests = (
        db.query(QuestInstance)
        .filter(QuestInstance.player_id == player.id, QuestInstance.status.in_(("AVAILABLE", "ACTIVE")))
        .all()
    )
    for q in quests:
        if q.paused:
            continue
        matches, amount = event_matches(q, ev_type, source, metadata)
        if matches and amount > 0:
            contrib = QuestContribution(id=new_id(), quest_id=q.id, player_id=player.id,
                                        source_activity_id=source_activity_id, amount=amount, created_at=utcnow())
            try:
                with db.begin_nested():
                    db.add(contrib)
                    db.flush()
            except IntegrityError:
                continue
            q.current = min(int(q.target), int(q.current) + amount)
            if q.status == "AVAILABLE":
                q.status = "ACTIVE"
            if _complete_if_ready(db, player, q):
                completed.append(q.id)
    return completed


def apply_contextual(db: Session, player: PlayerProfile, *, global_level: int, current_streak: int) -> list[str]:
    completed: list[str] = []
    quests = (
        db.query(QuestInstance)
        .filter(QuestInstance.player_id == player.id, QuestInstance.status.in_(("AVAILABLE", "ACTIVE")))
        .all()
    )
    for q in quests:
        if q.paused:
            continue
        value = None
        if q.objective_type == "REACH_LEVEL":
            value = global_level
        elif q.objective_type == "REACH_STREAK":
            value = current_streak
        if value is not None and value >= int(q.target):
            q.current = int(q.target)
            if q.status == "AVAILABLE":
                q.status = "ACTIVE"
            if _complete_if_ready(db, player, q):
                completed.append(q.id)
    return completed


def apply_award_side_effects(db: Session, player: PlayerProfile, outcome: progression_service.AwardOutcome) -> dict:
    """After any ledger award: XP quest progress, streak, contextual objectives,
    level/rank notifications, achievement/milestone evaluation."""
    result = {"completed_quests": [], "unlocked_achievements": [], "unlocked_milestones": [], "streak_milestone": None}
    if outcome.duplicate:
        return result
    # XP_EARNED quest progress (synthetic internal event; amount from ledger row)
    result["completed_quests"] += apply_event_to_quests(
        db, player, ev_type="XP_EARNED", source=outcome.path or "system",
        source_activity_id=outcome.transaction.activity_id,
        metadata={"xpAmount": outcome.amount},
    )
    streak_res = streak_service.apply_activity(db, player.id, streak_service.local_date_for(player, utcnow()))
    result["streak_milestone"] = streak_res.get("reached_milestone")
    if streak_res.get("reached_milestone"):
        notification_service.create(
            db, player, type="streak-milestone", title=f"{streak_res['reached_milestone']}-day streak",
            description="You have been active for consecutive days. Keep going — every day counts, and a missed day never erases progress.",
            route="/(tabs)/progress",
        )
    global_after = progression_service.calculate_level(prepo.xp_sum(db, player.id))
    result["completed_quests"] += apply_contextual(db, player, global_level=global_after, current_streak=streak_res["current"])
    if outcome.level_ups > 0:
        notification_service.create(
            db, player, type="level-up", title=f"Level {outcome.global_after_level}",
            description=f"You reached level {outcome.global_after_level}." + (f" (+{outcome.level_ups} levels)" if outcome.level_ups > 1 else ""),
            related_path=outcome.path, route="/(tabs)/progress",
        )
    if outcome.rank_before_tier != outcome.rank_after_tier:
        rank = progression_service.calculate_rank(outcome.global_after_level)
        notification_service.create(
            db, player, type="rank-up", title=f"{rank['label']} — {rank['title']}",
            description=f"Your rank advanced to {rank['label']}.",
            route="/(tabs)/progress",
        )
    evaluated = achievement_service.evaluate(db, player)
    result["unlocked_achievements"] = evaluated["unlocked_achievements"]
    result["unlocked_milestones"] = evaluated["unlocked_milestones"]
    return result


# ---------------------------------------------------------------- generation

def _end_of_local_day_utc(player: PlayerProfile, day) -> datetime:
    tz = streak_service.player_timezone(player)
    local_end = datetime.combine(day, time(23, 59, 59, 999999), tzinfo=tz)
    return local_end.astimezone(timezone.utc)


def _sweep_expired(db: Session, player: PlayerProfile, now: datetime) -> int:
    rows = (
        db.query(QuestInstance)
        .filter(QuestInstance.player_id == player.id,
                QuestInstance.status.in_(("AVAILABLE", "ACTIVE")),
                QuestInstance.expiration_date.isnot(None),
                QuestInstance.expiration_date < now)
        .all()
    )
    for q in rows:
        q.status = "EXPIRED"
        notification_service.create(
            db, player, type="quest-expired", title="Quest expired",
            description=f"\u201c{q.title}\u201d ended before completion. No XP was lost from your earned rewards.",
            related_path=q.path_id, related_quest_id=q.id, route="/(tabs)/quests",
        )
    db.flush()
    return len(rows)


def ensure_generated(db: Session, player: PlayerProfile, now: datetime | None = None) -> dict:
    now = now or utcnow()
    tz = streak_service.player_timezone(player)
    today_local = now.astimezone(tz).date()
    enabled = _enabled_paths(db, player)
    expired = _sweep_expired(db, player, now)
    added: list[QuestInstance] = []

    def exists(key: str) -> bool:
        return db.query(QuestInstance).filter(QuestInstance.player_id == player.id, QuestInstance.generation_key == key).one_or_none() is not None

    ordinal = today_local.toordinal()
    for path in enabled:
        # daily
        key = f"daily:{path}:{today_local.isoformat()}"
        if not exists(key):
            templates = DAILY_TEMPLATES.get(path) or []
            if templates:
                t = templates[ordinal % len(templates)]
                q = QuestInstance(
                    id=new_id(), player_id=player.id, title=t["title"], description=t["description"],
                    category="daily", path_id=path, objective_type=t["objectiveType"],
                    objective_filter=t.get("objectiveFilter"), target=int(t["target"]), current=0,
                    xp_reward=int(t["xpReward"]), difficulty=t["difficulty"], status="AVAILABLE",
                    start_date=now, expiration_date=_end_of_local_day_utc(player, today_local),
                    repeatability="daily", is_system_generated=True, generation_key=key, schema_version=1,
                )
                db.add(q); added.append(q)
        # weekly (Monday-start)
        monday = today_local - timedelta(days=today_local.weekday())
        wkey = f"weekly:{path}:{monday.isoformat()}"
        if not exists(wkey):
            templates = WEEKLY_TEMPLATES.get(path) or []
            if templates:
                t = templates[(ordinal // 7) % len(templates)]
                q = QuestInstance(
                    id=new_id(), player_id=player.id, title=t["title"], description=t["description"],
                    category="weekly", path_id=path, objective_type=t["objectiveType"],
                    objective_filter=t.get("objectiveFilter"), target=int(t["target"]), current=0,
                    xp_reward=int(t["xpReward"]), difficulty=t["difficulty"], status="AVAILABLE",
                    start_date=now, expiration_date=_end_of_local_day_utc(player, monday + timedelta(days=6)),
                    repeatability="weekly", is_system_generated=True, generation_key=wkey, schema_version=1,
                )
                db.add(q); added.append(q)
    db.flush()
    # milestone quests (once; LOCKED until path XP threshold)
    unlocked: list[QuestInstance] = []
    for t in MILESTONE_QUEST_TEMPLATES:
        key = f"milestone:{t['key']}"
        path_xp = prepo.xp_sum(db, player.id, t["pathId"])
        existing = db.query(QuestInstance).filter(QuestInstance.player_id == player.id, QuestInstance.generation_key == key).one_or_none()
        if existing is None:
            status = "AVAILABLE" if path_xp >= int(t["unlockPathXP"]) else "LOCKED"
            q = QuestInstance(
                id=new_id(), player_id=player.id, title=t["title"], description=t["description"],
                category="milestone", path_id=t["pathId"], objective_type=t["objectiveType"],
                objective_filter=t.get("objectiveFilter"), target=int(t["target"]), current=0,
                xp_reward=int(t["xpReward"]), difficulty=t["difficulty"], status=status,
                start_date=now, expiration_date=None, repeatability="once",
                is_system_generated=True, generation_key=key, schema_version=1,
            )
            db.add(q); added.append(q)
            if status == "AVAILABLE" and int(t["unlockPathXP"]) > 0:
                unlocked.append(q)
        elif existing.status == "LOCKED" and path_xp >= int(t["unlockPathXP"]):
            existing.status = "AVAILABLE"
            unlocked.append(existing)
            notification_service.create(
                db, player, type="system", title="Milestone quest unlocked",
                description=f"\u201c{existing.title}\u201d is now available.",
                related_path=existing.path_id, related_quest_id=existing.id, route="/(tabs)/quests",
            )
    db.flush()
    return {"added": added, "expired_count": expired, "unlocked": unlocked}


# ---------------------------------------------------------------- personal

def _active_personal_count(db: Session, player_id: str) -> int:
    return (
        db.query(QuestInstance)
        .filter(QuestInstance.player_id == player_id, QuestInstance.category == "personal",
                QuestInstance.status.in_(ACTIVE_PERSONAL_STATUSES), QuestInstance.reward_claimed.is_(False))
        .count()
    )


def create_personal(db: Session, player: PlayerProfile, data: dict) -> QuestInstance:
    objective = data.get("objectiveType") or data.get("objective_type")
    if objective not in OBJECTIVE_TYPES:
        raise validation(f"Unknown objective type '{objective}'.")
    difficulty = data.get("difficulty", "easy")
    if difficulty not in PERSONAL_QUEST_REWARDS:
        raise validation("Difficulty must be easy, medium or hard.")
    target = int(data.get("target", 0))
    if target < 1:
        raise validation("Target must be at least 1.")
    if _active_personal_count(db, player.id) >= MAX_ACTIVE_PERSONAL:
        raise conflict("personal-quest-limit", f"At most {MAX_ACTIVE_PERSONAL} active personal quests are allowed.")
    path_id = data.get("pathId") or data.get("path_id")
    filt = data.get("objectiveFilter") or data.get("objective_filter")
    # anti-farming cooldown: same objective claimed earlier today (player-local)
    tz = streak_service.player_timezone(player)
    today_local = utcnow().astimezone(tz).date()
    claimed_today = (
        db.query(QuestInstance)
        .filter(QuestInstance.player_id == player.id, QuestInstance.category == "personal",
                QuestInstance.objective_type == objective, QuestInstance.path_id == path_id,
                QuestInstance.reward_claimed.is_(True), QuestInstance.claim_date.isnot(None))
        .all()
    )
    for q in claimed_today:
        if q.claim_date.astimezone(tz).date() == today_local and (q.objective_filter or None) == (filt or None):
            raise conflict("quest-cooldown", "This objective was already rewarded today. Personal quest rewards have a daily cooldown per objective.")
    q = QuestInstance(
        id=data.get("id") or new_id(), player_id=player.id, title=str(data.get("title", "")).strip(),
        description=data.get("description", "") or "", category="personal", path_id=path_id,
        objective_type=objective, objective_filter=filt, target=target, current=0,
        xp_reward=int(PERSONAL_QUEST_REWARDS[difficulty]), difficulty=difficulty,
        status="AVAILABLE", start_date=utcnow(), expiration_date=None, repeatability="once",
        is_system_generated=False, generation_key=None, schema_version=1,
    )
    if not q.title:
        raise validation("Title is required.")
    db.add(q)
    db.flush()
    return q


def get_owned_quest(db: Session, player: PlayerProfile, quest_id: str) -> QuestInstance:
    q = db.query(QuestInstance).filter(QuestInstance.player_id == player.id, QuestInstance.id == quest_id).one_or_none()
    if q is None:
        raise not_found("Quest")
    return q


def update_personal(db: Session, player: PlayerProfile, quest_id: str, data: dict) -> QuestInstance:
    q = get_owned_quest(db, player, quest_id)
    if q.category != "personal":
        raise validation("Only personal quests can be edited.")
    if q.status in ("CLAIMED", "CANCELLED", "EXPIRED"):
        raise validation(f"A {q.status.lower()} quest cannot be edited.")
    objective_changed = False
    if "title" in data and data["title"] is not None:
        if not str(data["title"]).strip():
            raise validation("Title is required.")
        q.title = str(data["title"]).strip()
    if "description" in data and data["description"] is not None:
        q.description = data["description"]
    new_objective = data.get("objectiveType") or data.get("objective_type")
    if new_objective and new_objective != q.objective_type:
        if new_objective not in OBJECTIVE_TYPES:
            raise validation(f"Unknown objective type '{new_objective}'.")
        q.objective_type = new_objective
        objective_changed = True
    new_filter = data.get("objectiveFilter", data.get("objective_filter", "__keep__"))
    if new_filter != "__keep__" and (new_filter or None) != (q.objective_filter or None):
        q.objective_filter = new_filter
        objective_changed = True
    new_path = data.get("pathId", data.get("path_id", "__keep__"))
    if new_path != "__keep__" and new_path != q.path_id:
        q.path_id = new_path
        objective_changed = True
    if objective_changed:
        # Never silently keep incompatible progress.
        db.query(QuestContribution).filter(QuestContribution.quest_id == q.id).delete()
        q.current = 0
        if q.status == "COMPLETED":
            q.status = "AVAILABLE"
            q.completion_date = None
    if "difficulty" in data and data["difficulty"] in PERSONAL_QUEST_REWARDS and not q.reward_claimed:
        q.difficulty = data["difficulty"]
        q.xp_reward = int(PERSONAL_QUEST_REWARDS[data["difficulty"]])
    if "target" in data and data["target"] is not None:
        target = int(data["target"])
        if target < 1:
            raise validation("Target must be at least 1.")
        q.target = target
        q.current = min(int(q.current), target)
        if q.current >= target and q.status in ("AVAILABLE", "ACTIVE"):
            _complete_if_ready(db, player, q)
    db.flush()
    return q


def set_paused(db: Session, player: PlayerProfile, quest_id: str, paused: bool) -> QuestInstance:
    q = get_owned_quest(db, player, quest_id)
    if q.category != "personal":
        raise validation("Only personal quests can be paused.")
    if q.status in ("CLAIMED", "CANCELLED", "EXPIRED", "COMPLETED"):
        raise validation(f"A {q.status.lower()} quest cannot be paused or resumed.")
    q.paused = paused
    db.flush()
    return q


def cancel(db: Session, player: PlayerProfile, quest_id: str) -> QuestInstance:
    q = get_owned_quest(db, player, quest_id)
    if q.status == "CLAIMED":
        raise validation("A claimed quest cannot be cancelled; its history is preserved.")
    q.status = "CANCELLED"
    db.flush()
    return q


def claim(db: Session, player: PlayerProfile, quest_id: str) -> dict:
    q = get_owned_quest(db, player, quest_id)
    now = utcnow()
    if q.status == "CLAIMED" or q.reward_claimed:
        raise conflict("already-claimed", "This quest reward has already been claimed.")
    if q.status == "CANCELLED":
        raise validation("A cancelled quest cannot be claimed.")
    if q.status != "COMPLETED":
        raise validation("Only a completed quest can be claimed.")
    if q.expiration_date is not None and q.expiration_date < now:
        raise validation("This quest has expired and can no longer be claimed.")
    outcome = progression_service.award(
        db, player, activity_id=f"quest-reward:{q.id}", amount=int(q.xp_reward),
        path=q.path_id, source_type="quest", source_id=q.id,
        title=f"Quest reward: {q.title}", description=q.description,
        check_path_enabled=False,
    )
    q.status = "CLAIMED"
    q.reward_claimed = True
    q.claim_date = now
    prepo.bump_counter(db, player.id, "QUESTS_CLAIMED", 1)
    notification_service.create(
        db, player, type="xp-earned", title=f"Quest claimed: +{int(q.xp_reward)} XP",
        description=q.title, related_path=q.path_id, related_quest_id=q.id, route="/(tabs)/quests",
    )
    if not outcome.duplicate:
        apply_award_side_effects(db, player, outcome)
    achievement_service.evaluate(db, player)
    db.flush()
    return {"quest": q, "xp_awarded": int(outcome.amount), "transaction_id": outcome.transaction.id, "duplicate": outcome.duplicate}
