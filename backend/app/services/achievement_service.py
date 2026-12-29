"""System achievement + milestone evaluation (server mirror of Phase 4).

Unlocks fire once, award through the ledger with stable activity ids, and
create notifications. Unlocks are system-derived from recorded events, so
their verification_status is 'verified' — user-recorded achievements are a
separate table and remain self-reported unless evidence is attached."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.catalog import ACHIEVEMENT_DEFINITIONS, MILESTONE_DEFINITIONS
from app.models.achievement import AchievementDefinition, PlayerAchievementUnlock, PlayerMilestoneUnlock
from app.models.player import PlayerProfile
from app.repositories import progression_repository as prepo
from app.services import notification_service, progression_service


def seed_definitions(db: Session) -> None:
    for d in ACHIEVEMENT_DEFINITIONS:
        row = db.get(AchievementDefinition, d["id"])
        if row is None:
            db.add(AchievementDefinition(
                id=d["id"], name=d["name"], description=d["description"], category=d["category"],
                rarity=d["rarity"], icon=d.get("icon", ""), condition=d["condition"],
                path_id=d.get("pathId"), reward_xp=int(d["rewardXP"]), hidden=bool(d.get("hidden")),
                display_order=int(d.get("displayOrder", 0)), active=bool(d.get("active", True)),
            ))
    db.flush()


def _definitions(db: Session) -> list[dict]:
    rows = db.query(AchievementDefinition).filter(AchievementDefinition.active.is_(True)).all()
    if rows:
        return [{
            "id": r.id, "name": r.name, "description": r.description, "category": r.category,
            "rarity": r.rarity, "icon": r.icon, "condition": r.condition, "pathId": r.path_id,
            "rewardXP": int(r.reward_xp), "hidden": bool(r.hidden), "displayOrder": int(r.display_order),
        } for r in rows]
    return list(ACHIEVEMENT_DEFINITIONS)


def _condition_met(condition: dict, counters: dict[str, int], global_level: int, longest_streak: int) -> bool:
    kind = condition.get("kind")
    target = int(condition.get("target", 0))
    if kind == "counter":
        return counters.get(str(condition.get("key", "")), 0) >= target
    if kind == "level":
        return global_level >= target
    if kind == "streak":
        return longest_streak >= target
    return False


def _counters(db: Session, player_id: str) -> dict[str, int]:
    from app.models.progression import PlayerCounter
    rows = db.query(PlayerCounter).filter(PlayerCounter.player_id == player_id).all()
    return {r.key: int(r.value) for r in rows}


def evaluate(db: Session, player: PlayerProfile) -> dict:
    """Evaluate all achievement + milestone conditions against current state.
    Returns {unlocked_achievements: [...ids], unlocked_milestones: [...ids]}.

    Runs to a fixpoint: unlock awards grant XP and bump counters
    (LEVEL_UPS, level/XP thresholds), which can satisfy further conditions
    within this same evaluation — mirroring the client's processor, which
    sees counters mutate as rewards are applied in one commit."""
    unlocked_a: list[str] = []
    unlocked_m: list[str] = []
    while True:
        counters = _counters(db, player.id)
        global_xp = prepo.xp_sum(db, player.id)
        global_level = progression_service.calculate_level(global_xp)
        streak_row = prepo.get_streak(db, player.id)
        longest = int(streak_row.longest_streak) if streak_row else 0
        progressed = False

        existing = {u.definition_id for u in db.query(PlayerAchievementUnlock).filter(PlayerAchievementUnlock.player_id == player.id).all()}
        for defn in _definitions(db):
            if defn["id"] in existing:
                continue
            if _condition_met(defn["condition"], counters, global_level, longest):
                row = PlayerAchievementUnlock(player_id=player.id, definition_id=defn["id"])
                db.add(row)
                db.flush()
                progression_service.award(
                    db, player, activity_id=f"achievement-unlock:{defn['id']}",
                    amount=int(defn["rewardXP"]), path=defn.get("pathId"),
                    source_type="achievement", source_id=defn["id"],
                    title=f"Achievement: {defn['name']}", description=defn["description"],
                    check_path_enabled=False,
                )
                notification_service.create(
                    db, player, type="achievement-unlocked", title="Achievement unlocked",
                    description=f"{defn['name']} \u2014 {defn['description']} (+{defn['rewardXP']} XP)",
                    related_path=defn.get("pathId"), related_achievement_id=defn["id"], route="/(tabs)/awards",
                )
                unlocked_a.append(defn["id"])
                progressed = True

        existing_m = {u.milestone_id for u in db.query(PlayerMilestoneUnlock).filter(PlayerMilestoneUnlock.player_id == player.id).all()}
        for defn in MILESTONE_DEFINITIONS:
            if defn["id"] in existing_m:
                continue
            if _condition_met(defn["condition"], counters, global_level, longest):
                row = PlayerMilestoneUnlock(player_id=player.id, milestone_id=defn["id"])
                db.add(row)
                db.flush()
                progression_service.award(
                    db, player, activity_id=f"milestone-reward:{defn['id']}",
                    amount=int(defn["rewardXP"]), path=defn.get("pathId"),
                    source_type="milestone", source_id=defn["id"],
                    title=f"Milestone: {defn['name']}", description=defn["description"],
                    check_path_enabled=False,
                )
                notification_service.create(
                    db, player, type="milestone-unlocked", title="Milestone reached",
                    description=f"{defn['name']} \u2014 {defn['description']} (+{defn['rewardXP']} XP)",
                    related_path=defn.get("pathId"), route="/(tabs)/progress",
                )
                unlocked_m.append(defn["id"])
                progressed = True

        if not progressed:
            break
    return {"unlocked_achievements": unlocked_a, "unlocked_milestones": unlocked_m}
