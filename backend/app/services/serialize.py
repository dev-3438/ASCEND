"""ORM -> wire dict helpers (camelCase to match the mobile client)."""
from __future__ import annotations

from datetime import datetime, timezone


def iso(dt) -> str | None:
    if dt is None:
        return None
    if isinstance(dt, str):
        return dt
    return dt.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def fields(obj, names: list[str]) -> dict:
    return {n: getattr(obj, n) for n in names}


def ledger_entry(tx) -> dict:
    return {
        "id": tx.id, "activityId": tx.activity_id, "title": tx.title,
        "description": tx.description, "path": tx.path, "amount": int(tx.amount),
        "type": tx.tx_type, "status": tx.status, "sourceType": tx.source_type,
        "createdAt": iso(tx.created_at),
    }


def quest_out(quest, contributions=None) -> dict:
    return {
        "id": quest.id,
        "playerId": quest.player_id,
        "title": quest.title,
        "description": quest.description,
        "category": quest.category,
        "pathId": quest.path_id,
        "objectiveType": quest.objective_type,
        "objectiveFilter": quest.objective_filter,
        "target": int(quest.target),
        "current": int(quest.current),
        "xpReward": int(quest.xp_reward),
        "difficulty": quest.difficulty,
        "status": quest.status,
        "createdAt": iso(quest.created_at),
        "startDate": iso(quest.start_date),
        "expirationDate": iso(quest.expiration_date),
        "completionDate": iso(quest.completion_date),
        "claimDate": iso(quest.claim_date),
        "repeatability": quest.repeatability,
        "isSystemGenerated": bool(quest.is_system_generated),
        "rewardClaimed": bool(quest.reward_claimed),
        "contributions": contributions if contributions is not None else [],
        "generationKey": quest.generation_key,
        "paused": bool(quest.paused),
    }


def notification_out(n) -> dict:
    return {
        "id": n.id, "playerId": n.player_id, "type": n.type, "category": n.category,
        "title": n.title, "description": n.description, "read": bool(n.read),
        "relatedPath": n.related_path, "relatedQuestId": n.related_quest_id,
        "relatedAchievementId": n.related_achievement_id, "route": n.route,
        "createdAt": iso(n.created_at),
    }
