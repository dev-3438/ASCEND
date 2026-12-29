"""Authoritative progression engine (server mirror of the client's Phase 2 rules).

Rules preserved exactly:
- Level cost L->L+1 = 100 + (L-1)*50; cumulative XP closed form.
- Ranks E/D/C/B/A/S by global level only.
- Hybrid rule: a path award credits BOTH global XP and that path's XP;
  global sums every transaction; path sums only its own. Global level is
  never derived from path levels.
- Duplicate activity ids are rejected (idempotent return of the original).
- Reversals are compensating negative rows; originals flip to 'reversed'
  but are never edited or deleted.
"""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

from sqlalchemy.orm import Session

from app.core.catalog import RANK_TIERS, XP_CURVE
from app.core.exceptions import validation
from app.models.base import new_id, utcnow
from app.models.player import PlayerProfile, PlayerSettings
from app.models.progression import XpTransaction
from app.repositories import progression_repository as repo

PATHS = ("academics", "dsa", "gate", "achievements")


def xp_required_to_advance_from_level(level: int) -> int:
    safe = max(int(level), 1)
    return int(XP_CURVE["baseXPForLevelUp"] + (safe - 1) * XP_CURVE["additionalXPPerLevel"])


def cumulative_xp_for_level(level: int) -> int:
    safe = max(int(level), 1)
    steps = safe - 1
    return int(steps * XP_CURVE["baseXPForLevelUp"] + XP_CURVE["additionalXPPerLevel"] * ((steps - 1) * steps) / 2)


def calculate_level(total_xp: int) -> int:
    safe = max(int(total_xp), 0)
    level = 1
    while safe >= cumulative_xp_for_level(level + 1):
        level += 1
    return level


def level_progress(total_xp: int) -> dict:
    safe = max(int(total_xp), 0)
    level = calculate_level(safe)
    current_cum = cumulative_xp_for_level(level)
    span = xp_required_to_advance_from_level(level)
    in_level = safe - current_cum
    return {
        "level": level,
        "totalXP": safe,
        "currentLevelXP": in_level,
        "xpToNextLevel": span,
        "remainingXP": max(span - in_level, 0),
        "progressRatio": (in_level / span) if span > 0 else 0.0,
    }


def calculate_rank(level: int) -> dict:
    safe = max(int(level), 1)
    current = RANK_TIERS[0]
    index = 0
    for i, tier in enumerate(RANK_TIERS):
        if safe >= tier["minLevel"] and (tier["maxLevel"] is None or safe <= tier["maxLevel"]):
            current = tier
            index = i
            break
    nxt = RANK_TIERS[index + 1] if index < len(RANK_TIERS) - 1 else None
    return {
        "tier": current["tier"],
        "label": f"{current['tier']}-RANK",
        "title": current["title"],
        "minLevel": current["minLevel"],
        "maxLevel": current["maxLevel"],
        "nextTier": nxt["tier"] if nxt else None,
        "levelsToNextRank": max(nxt["minLevel"] - safe, 0) if nxt else None,
    }


def _enabled_paths(settings: PlayerSettings | None) -> list[str]:
    if settings and settings.enabled_paths:
        return list(settings.enabled_paths)
    return list(PATHS)


@dataclass
class AwardOutcome:
    transaction: XpTransaction
    duplicate: bool
    global_before_level: int
    global_after_level: int
    rank_before_tier: str
    rank_after_tier: str
    amount: int
    path: str | None

    @property
    def level_ups(self) -> int:
        return max(0, self.global_after_level - self.global_before_level)


def award(
    db: Session,
    player: PlayerProfile,
    *,
    activity_id: str,
    amount: int,
    path: str | None,
    source_type: str,
    source_id: str | None = None,
    title: str = "",
    description: str = "",
    metadata: dict | None = None,
    occurred_at: datetime | None = None,
    check_path_enabled: bool = True,
) -> AwardOutcome:
    """Post an XP award. The amount is ALWAYS decided by the caller from the
    server catalog — this function never accepts a client-supplied amount
    through the API layer (routes map activities to catalog values)."""
    if not isinstance(amount, int) or amount <= 0:
        raise validation("XP amount must be a positive whole number.")
    settings = db.get(PlayerSettings, player.id)
    if path is not None and check_path_enabled and path not in _enabled_paths(settings):
        raise validation(f"Progression path '{path}' is disabled.", {"reason": "path-disabled"})

    existing = repo.earned_tx_by_activity(db, player.id, activity_id)
    global_before = repo.xp_sum(db, player.id)
    level_before = calculate_level(global_before)
    rank_before = calculate_rank(level_before)["tier"]
    if existing is not None:
        return AwardOutcome(existing, True, level_before, level_before, rank_before, rank_before, existing.amount, existing.path)

    tx = XpTransaction(
        id=new_id(),
        player_id=player.id,
        activity_id=activity_id,
        idempotency_key=activity_id,
        path=path,
        amount=amount,
        tx_type="earned",
        status="posted",
        source_type=source_type,
        source_id=source_id,
        title=title or "Activity completed",
        description=description,
        metadata_json=metadata or {},
        created_at=occurred_at or utcnow(),
    )
    db.add(tx)
    db.flush()

    global_after = global_before + amount
    level_after = calculate_level(global_after)
    rank_after = calculate_rank(level_after)["tier"]
    repo.bump_counter(db, player.id, "XP_EARNED_TOTAL", amount)
    repo.bump_counter(db, player.id, "XP_EARNED", 1)
    if level_after > level_before:
        repo.bump_counter(db, player.id, "LEVEL_UPS", level_after - level_before)
    return AwardOutcome(tx, False, level_before, level_after, rank_before, rank_after, amount, path)


def reverse(db: Session, player: PlayerProfile, activity_ids: list[str]) -> tuple[list[XpTransaction], int]:
    """Compensating reversals for posted awards. Returns (rows, total_xp_removed)."""
    reversed_rows: list[XpTransaction] = []
    total = 0
    for activity_id in activity_ids:
        tx = repo.earned_tx_by_activity(db, player.id, activity_id)
        if tx is None or tx.status != "posted":
            continue
        comp = XpTransaction(
            id=new_id(),
            player_id=player.id,
            activity_id=tx.activity_id,
            idempotency_key=f"reversal:{tx.id}",
            path=tx.path,
            amount=-int(tx.amount),
            tx_type="reversal",
            reverses_tx_id=tx.id,
            status="posted",
            source_type="reversal",
            source_id=tx.source_id,
            title=f"Reversed: {tx.title}",
            description="Compensating transaction for a reversed activity.",
            metadata_json={"reason": "activity-reversed"},
        )
        db.add(comp)
        tx.status = "reversed"
        total += int(tx.amount)
        reversed_rows.append(comp)
        repo.bump_counter(db, player.id, "XP_EARNED_TOTAL", -int(tx.amount))
    db.flush()
    return reversed_rows, total


def summary(db: Session, player: PlayerProfile) -> dict:
    settings = db.get(PlayerSettings, player.id)
    enabled = _enabled_paths(settings)
    global_xp = repo.xp_sum(db, player.id)
    gprog = level_progress(global_xp)
    paths = []
    for path in PATHS:
        p = level_progress(repo.xp_sum(db, player.id, path))
        paths.append({"path": path, "enabled": path in enabled, "progress": p})
    streak = repo.get_streak(db, player.id)
    total_activities = (
        db.query(XpTransaction)
        .filter(XpTransaction.player_id == player.id, XpTransaction.tx_type == "earned")
        .count()
    )
    return {
        "playerId": player.id,
        "globalXP": global_xp,
        "globalProgress": gprog,
        "rank": calculate_rank(gprog["level"]),
        "paths": paths,
        "currentStreak": int(streak.current_streak) if streak else 0,
        "longestStreak": int(streak.longest_streak) if streak else 0,
        "totalActivities": int(total_activities),
    }
