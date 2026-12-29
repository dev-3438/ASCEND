"""Offline-first synchronization: operation push with per-operation
acknowledgement + idempotency, cursor pull, and safe first-login migration
of pre-existing local data (spec sections 16-17).

Conflict policies (per entity, never generic last-write-wins for progression):
- XP ledger / quest rewards / unlocks: server-authoritative, append-only.
- Domain records: upsert by client-preserved id; finalized academic results
  are immutable snapshots (clients cannot overwrite them via sync).
- Domain deletes create tombstones and reverse eligible XP server-side.
- Notifications: server-authoritative read/delete state.
- Settings/profile fields: last-write-wins (safe, non-progression data).
"""
from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.catalog import ACHIEVEMENT_XP_BY_KIND, DSA_XP_REWARDS, PERSONAL_QUEST_REWARDS
from app.core.exceptions import AppError, validation
from app.models.base import new_id, utcnow
from app.models.player import PlayerProfile
from app.models.sync import MigrationBatch, SyncOp, Tombstone
from app.schemas import academics as ac_schemas
from app.schemas import achievements as ach_schemas
from app.schemas import dsa as dsa_schemas
from app.schemas import gate as gate_schemas
from app.schemas import player as player_schemas
from app.schemas import quest as quest_schemas
from app.services import (
    academic_service, achievement_service, dsa_service, event_service,
    gate_service, player_service, progression_service, quest_service, records_service,
)
from app.services.serialize import iso, quest_out


def _dump(model_cls, payload: dict) -> dict:
    return model_cls.model_validate(payload).model_dump(by_alias=False)


def _find_owned(db, model, player_id, entity_id):
    if not entity_id:
        return None
    return db.query(model).filter(model.player_id == player_id, model.id == entity_id).one_or_none()


# ---------------------------------------------------------------- upsert handlers

def _h_dsa_problem(db, player, payload):
    row = dsa_service.upsert_problem(db, player, _dump(dsa_schemas.ProblemIn, payload))
    return {"id": row.id}

def _h_dsa_contest(db, player, payload):
    row = dsa_service.upsert_contest(db, player, _dump(dsa_schemas.ContestIn, payload))
    return {"id": row.id}

def _h_dsa_session(db, player, payload):
    row = dsa_service.upsert_session(db, player, _dump(dsa_schemas.SessionIn, payload))
    return {"id": row.id}

def _h_gate_profile(db, player, payload):
    row = gate_service.upsert_profile(db, player, _dump(gate_schemas.GateProfileIn, payload))
    return {"id": row.id}

def _h_gate_subject(db, player, payload):
    row = gate_service.upsert_subject(db, player, _dump(gate_schemas.GateSubjectIn, payload))
    return {"id": row.id}

def _h_gate_topic(db, player, payload):
    row = gate_service.upsert_topic(db, player, _dump(gate_schemas.GateTopicIn, payload))
    return {"id": row.id}

def _h_gate_lecture(db, player, payload):
    row = gate_service.upsert_lecture(db, player, _dump(gate_schemas.LectureIn, payload))
    return {"id": row.id}

def _h_gate_dpp(db, player, payload):
    row = gate_service.upsert_dpp(db, player, _dump(gate_schemas.DppIn, payload))
    return {"id": row.id}

def _h_gate_pyq(db, player, payload):
    row = gate_service.upsert_pyq(db, player, _dump(gate_schemas.PyqIn, payload))
    return {"id": row.id}

def _h_gate_mock(db, player, payload):
    row = gate_service.upsert_mock(db, player, _dump(gate_schemas.MockIn, payload))
    return {"id": row.id}

def _h_gate_revision(db, player, payload):
    row = gate_service.upsert_revision(db, player, _dump(gate_schemas.RevisionIn, payload))
    return {"id": row.id}

def _h_education_profile(db, player, payload):
    row = academic_service.upsert_profile(db, player, _dump(ac_schemas.EducationProfileIn, payload))
    return {"id": row.id}

def _h_grading_scheme(db, player, payload):
    data = _dump(ac_schemas.GradingSchemeIn, payload)
    sid = data.get("id")
    existing = academic_service.arepo.get_scheme(db, player.id, sid) if sid else None
    if existing is not None and existing.player_id == player.id:
        row = academic_service.update_scheme(db, player, sid, data)
    else:
        row = academic_service.create_scheme(db, player, data)
    return {"id": row.id}

def _h_academic_term(db, player, payload):
    row = academic_service.upsert_term(db, player, _dump(ac_schemas.TermIn, payload))
    return {"id": row.id}

def _h_academic_subject(db, player, payload):
    row, _ = academic_service.upsert_subject(db, player, _dump(ac_schemas.SubjectIn, payload))
    return {"id": row.id}

def _h_achievement_record(db, player, payload):
    row = records_service.upsert_record(db, player, _dump(ach_schemas.AchievementRecordIn, payload))
    return {"id": row.id}

def _h_personal_quest(db, player, payload):
    data = _dump(quest_schemas.PersonalQuestCreate, payload)
    data["id"] = payload.get("id")
    existing = _find_owned(db, quest_service.QuestInstance, player.id, payload.get("id"))
    if existing is not None and existing.category == "personal":
        row = quest_service.update_personal(db, player, existing.id, {
            "title": data.get("title"), "description": data.get("description"),
            "objectiveType": data.get("objective_type"), "objectiveFilter": data.get("objective_filter"),
            "target": data.get("target"), "difficulty": data.get("difficulty"), "pathId": data.get("path_id"),
        })
    else:
        row = quest_service.create_personal(db, player, {
            "id": data.get("id"), "title": data.get("title"), "description": data.get("description"),
            "objectiveType": data.get("objective_type"), "objectiveFilter": data.get("objective_filter"),
            "target": data.get("target"), "difficulty": data.get("difficulty"), "pathId": data.get("path_id"),
        })
    return {"id": row.id}

def _h_player_settings(db, player, payload):
    data = _dump(player_schemas.SettingsUpdate, payload)
    player_service.update_settings(db, player, data)
    return {"id": player.id}

def _h_player_profile(db, player, payload):
    data = _dump(player_schemas.PlayerUpdate, payload)
    player_service.update_player(db, player, data)
    return {"id": player.id}

def _h_activity_event(db, player, payload):
    outcome = event_service.process_event(
        db, player, ev_type=payload.get("type", ""), source=payload.get("source", "system"),
        source_activity_id=payload.get("sourceActivityId", ""), occurred_at=payload.get("timestamp"),
        metadata=payload.get("metadata") or {}, event_id=payload.get("id"),
        client_submitted=True,
    )
    return {"duplicate": outcome["duplicate"], "completedQuests": outcome["completed_quests"]}

def _h_quest_claim(db, player, payload, entity_id):
    result = quest_service.claim(db, player, entity_id or payload.get("questId", ""))
    return {"xpAwarded": result["xp_awarded"], "transactionId": result["transaction_id"]}

def _h_notification_update(db, player, payload, entity_id, operation):
    from app.models.notification import Notification
    nid = entity_id or payload.get("notificationId", "")
    row = _find_owned(db, Notification, player.id, nid)
    if row is None:
        raise validation("Notification not found.")
    row.read = operation != "unread"
    db.flush()
    return {"id": row.id, "read": row.read}


UPSERT_HANDLERS = {
    "dsa_problem": _h_dsa_problem, "dsa_contest": _h_dsa_contest, "dsa_session": _h_dsa_session,
    "gate_profile": _h_gate_profile, "gate_subject": _h_gate_subject, "gate_topic": _h_gate_topic,
    "gate_lecture": _h_gate_lecture, "gate_dpp": _h_gate_dpp, "gate_pyq": _h_gate_pyq,
    "gate_mock": _h_gate_mock, "gate_revision": _h_gate_revision,
    "education_profile": _h_education_profile, "grading_scheme": _h_grading_scheme,
    "academic_term": _h_academic_term, "academic_subject": _h_academic_subject,
    "achievement_record": _h_achievement_record, "personal_quest": _h_personal_quest,
    "player_settings": _h_player_settings, "player_profile": _h_player_profile,
}

DELETE_HANDLERS = {
    "dsa_problem": dsa_service.delete_problem, "dsa_contest": dsa_service.delete_contest,
    "dsa_session": dsa_service.delete_session, "gate_subject": gate_service.delete_subject,
    "gate_topic": gate_service.delete_topic, "gate_lecture": gate_service.delete_lecture,
    "gate_dpp": gate_service.delete_dpp, "gate_pyq": gate_service.delete_pyq,
    "gate_mock": gate_service.delete_mock, "gate_revision": gate_service.delete_revision,
    "academic_term": academic_service.delete_term, "academic_subject": academic_service.delete_subject,
    "achievement_record": records_service.delete_record,
}


def _tombstone(db, player_id, entity_type, entity_id):
    row = db.query(Tombstone).filter(Tombstone.player_id == player_id, Tombstone.entity_type == entity_type,
                                     Tombstone.entity_id == entity_id).one_or_none()
    if row is None:
        db.add(Tombstone(id=new_id(), player_id=player_id, entity_type=entity_type, entity_id=entity_id))


def _dispatch(db, player, op: dict) -> dict:
    entity_type = op["entityType"]
    operation = op["operation"]
    entity_id = op.get("entityId")
    payload = op.get("payload") or {}
    # Never trust a payload playerId: identity comes from the token.
    claimed_pid = payload.pop("playerId", None)
    if claimed_pid is not None and claimed_pid != player.id and operation in ("upsert", "event"):
        # Local (pre-cloud) player ids differ by design; the server player is
        # authoritative, so we simply ignore client player ids rather than
        # rejecting otherwise-valid offline records.
        pass
    if operation == "upsert":
        handler = UPSERT_HANDLERS.get(entity_type)
        if handler is None:
            raise validation(f"Unknown entity type '{entity_type}'.")
        return handler(db, player, payload)
    if operation == "delete":
        handler = DELETE_HANDLERS.get(entity_type)
        if handler is None:
            raise validation(f"Entity type '{entity_type}' cannot be deleted via sync.")
        handler(db, player, entity_id)
        _tombstone(db, player.id, entity_type, entity_id)
        return {"deleted": entity_id}
    if operation == "event":
        return _h_activity_event(db, player, payload)
    if operation == "claim":
        return _h_quest_claim(db, player, payload, entity_id)
    if operation in ("read", "unread"):
        return _h_notification_update(db, player, payload, entity_id, operation)
    raise validation(f"Unknown operation '{operation}'.")


def push(db: Session, player: PlayerProfile, operations: list[dict]) -> dict:
    results = []
    applied = rejected = duplicates = 0
    for op in operations:
        op_id = op.get("opId") or new_id()
        existing = db.query(SyncOp).filter(SyncOp.player_id == player.id, SyncOp.op_id == op_id).one_or_none()
        if existing is not None:
            duplicates += 1
            results.append({"opId": op_id, "status": "duplicate", "entityType": op.get("entityType", ""),
                            "entityId": existing.entity_id, "error": existing.error, "result": existing.result})
            continue
        result_payload = None
        error: str | None = None
        status = "applied"
        try:
            with db.begin_nested():
                result_payload = _dispatch(db, player, op)
        except AppError as exc:
            status = "rejected"
            error = exc.message
        except Exception as exc:  # never fail the whole batch for one bad op
            status = "rejected"
            error = f"{type(exc).__name__}: {exc}"[:500]
        rec = SyncOp(id=new_id(), player_id=player.id, op_id=op_id,
                     entity_type=op.get("entityType", ""), operation=op.get("operation", ""),
                     entity_id=op.get("entityId"), status=status, result=result_payload, error=error)
        db.add(rec)
        db.flush()
        if status == "applied":
            applied += 1
        else:
            rejected += 1
        results.append({"opId": op_id, "status": status, "entityType": op.get("entityType", ""),
                        "entityId": op.get("entityId"), "error": error, "result": result_payload})
    return {"results": results, "applied": applied, "rejected": rejected, "duplicates": duplicates}


# ---------------------------------------------------------------- pull

def _parse_cursor(value: str | None) -> datetime:
    if not value:
        return datetime(1970, 1, 1)
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def _dump_model(model_cls, row) -> dict:
    return model_cls.model_validate(row).model_dump(by_alias=True, mode="json")


def pull(db: Session, player: PlayerProfile, cursor: str | None, limit_per_type: int = 500) -> dict:
    from app.models.academic import AcademicSubject, AcademicTerm, EducationProfile, GradingScheme
    from app.models.dsa import DsaContest, DsaPracticeSession, DsaProblem
    from app.models.gate import GateDppSession, GateLecture, GateMockTest, GateProfile, GatePyqSession, GateRevision, GateSubject, GateTopic
    from app.models.achievement import AchievementRecord
    from app.models.notification import Notification
    from app.models.quest import QuestContribution, QuestInstance
    from app.repositories import notification_repository as nrepo

    since = _parse_cursor(cursor)
    max_seen = since
    changes: dict[str, list[dict]] = {}

    def rows_since(model):
        rows = (
            db.query(model)
            .filter(model.player_id == player.id, model.updated_at > since)
            .order_by(model.updated_at, model.id)
            .limit(limit_per_type)
            .all()
        )
        return rows

    def track(rows):
        nonlocal max_seen
        for r in rows:
            ua = r.updated_at
            if ua is not None and ua.tzinfo is not None:
                ua = ua.astimezone(timezone.utc).replace(tzinfo=None)
            if ua and ua > max_seen:
                max_seen = ua

    specs = [
        ("academic_term", AcademicTerm, lambda r: _dump_model(ac_schemas.TermOut, r)),
        ("dsa_problem", DsaProblem, lambda r: _dump_model(dsa_schemas.ProblemOut, r)),
        ("dsa_contest", DsaContest, lambda r: _dump_model(dsa_schemas.ContestOut, r)),
        ("dsa_session", DsaPracticeSession, lambda r: _dump_model(dsa_schemas.SessionOut, r)),
        ("gate_profile", GateProfile, lambda r: _dump_model(gate_schemas.GateProfileOut, r)),
        ("gate_subject", GateSubject, lambda r: _dump_model(gate_schemas.GateSubjectOut, r)),
        ("gate_topic", GateTopic, lambda r: _dump_model(gate_schemas.GateTopicOut, r)),
        ("gate_lecture", GateLecture, lambda r: _dump_model(gate_schemas.LectureOut, r)),
        ("gate_dpp", GateDppSession, lambda r: _dump_model(gate_schemas.DppOut, r)),
        ("gate_pyq", GatePyqSession, lambda r: _dump_model(gate_schemas.PyqOut, r)),
        ("gate_mock", GateMockTest, lambda r: _dump_model(gate_schemas.MockOut, r)),
        ("gate_revision", GateRevision, lambda r: _dump_model(gate_schemas.RevisionOut, r)),
        ("achievement_record", AchievementRecord, lambda r: _dump_model(ach_schemas.AchievementRecordOut, r)),
        ("notification", Notification, lambda r: __import__("app.services.serialize", fromlist=["notification_out"]).notification_out(r)),
    ]
    for entity_type, model, serializer in specs:
        try:
            rows = rows_since(model)
        except Exception:
            continue
        track(rows)
        if rows:
            changes[entity_type] = [serializer(r) for r in rows]

    # Subjects include nested assessments.
    subject_rows = rows_since(AcademicSubject)
    track(subject_rows)
    if subject_rows:
        out = []
        for s in subject_rows:
            comps = academic_service.arepo.components_of_subject(db, player.id, s.id)
            out.append(academic_service.subject_out(s, comps))
        changes["academic_subject"] = out

    # Education profile + own schemes (presets are static; ship own only + active scheme id).
    profile = academic_service.arepo.get_profile(db, player.id)
    if profile is not None and profile.updated_at > since:
        track([profile])
        changes["education_profile"] = [_dump_model(ac_schemas.EducationProfileOut, profile)]
    schemes = [s for s in academic_service.arepo.list_schemes(db, player.id) if s.player_id == player.id]
    changed_schemes = [s for s in schemes if s.updated_at > since]
    track(changed_schemes)
    if changed_schemes:
        changes["grading_scheme"] = [academic_service.scheme_out(s) for s in changed_schemes]

    # Quests (with contributions) — server-generated ones included.
    quest_rows = rows_since(QuestInstance)
    track(quest_rows)
    if quest_rows:
        out = []
        for q in quest_rows:
            contribs = db.query(QuestContribution).filter(QuestContribution.quest_id == q.id).all()
            out.append(quest_out(q, [{"sourceActivityId": c.source_activity_id, "amount": int(c.amount)} for c in contribs]))
        changes["quest"] = out

    # Tombstones since cursor.
    tomb_rows = (
        db.query(Tombstone)
        .filter(Tombstone.player_id == player.id, Tombstone.deleted_at > since)
        .order_by(Tombstone.deleted_at, Tombstone.id)
        .limit(limit_per_type)
        .all()
    )
    tombstones = []
    for t in tomb_rows:
        da = t.deleted_at
        if da is not None and da.tzinfo is not None:
            da = da.astimezone(timezone.utc).replace(tzinfo=None)
        if da and da > max_seen:
            max_seen = da
        tombstones.append({"entityType": t.entity_type, "entityId": t.entity_id, "deletedAt": iso(t.deleted_at)})

    # Gamification snapshot (counters/streak/unlocks) — always current, small payload.
    from app.models.progression import PlayerCounter, PlayerStreak
    from app.models.achievement import PlayerAchievementUnlock, PlayerMilestoneUnlock
    counters = {r.key: int(r.value) for r in db.query(PlayerCounter).filter(PlayerCounter.player_id == player.id).all()}
    streak_row = db.get(PlayerStreak, player.id)
    unlocks = db.query(PlayerAchievementUnlock).filter(PlayerAchievementUnlock.player_id == player.id).all()
    milestones = db.query(PlayerMilestoneUnlock).filter(PlayerMilestoneUnlock.player_id == player.id).all()
    changes["gamification"] = [{
        "counters": counters,
        "streak": {
            "currentStreak": int(streak_row.current_streak) if streak_row else 0,
            "longestStreak": int(streak_row.longest_streak) if streak_row else 0,
            "lastActiveDate": streak_row.last_active_date if streak_row else None,
            "activeDays": list(streak_row.active_days or []) if streak_row else [],
        },
        "achievementUnlocks": [{"achievementId": u.definition_id, "unlockedAt": iso(u.unlocked_at)} for u in unlocks],
        "milestoneUnlocks": [{"milestoneId": m.milestone_id, "unlockedAt": iso(m.unlocked_at)} for m in milestones],
    }]

    return {
        "cursor": iso(max_seen) or cursor or "",
        "changes": changes,
        "tombstones": tombstones,
        "progression_summary": progression_service.summary(db, player),
        "unread_notifications": nrepo.unread_count(db, player.id),
    }


# ---------------------------------------------------------------- migration

def _expected_amount(activity_id: str, ctx: dict) -> int | None:
    """Server-catalog amount for a (preserved) client activity id, or None when
    the activity is provisional/demo data that cannot be re-derived."""
    if activity_id.startswith("dsa:problem-solved:"):
        problem = ctx["problems"].get(activity_id.split(":", 2)[2])
        return int(DSA_XP_REWARDS[problem.difficulty]) if problem else None
    if activity_id.startswith("dsa:problem-revisited:"):
        return 5
    if activity_id.startswith("dsa:contest-milestone:"):
        return 25
    if activity_id.startswith("dsa:practice-session:"):
        return 10
    if activity_id.startswith("gate:lecture-completed:"):
        return 15
    if activity_id.startswith("gate:dpp:"):
        return 20
    if activity_id.startswith("gate:pyq:"):
        return 25
    if activity_id.startswith("gate:mock:"):
        return 50
    if activity_id.startswith("gate:topic-learning:"):
        return 10
    if activity_id.startswith("gate:revision:"):
        return 10
    if activity_id.startswith("academics:subject-added:"):
        return 5
    if activity_id.startswith("academics:marks-finalized:"):
        return 15
    if activity_id.startswith("academics:semester-completed:"):
        return 50
    if activity_id.startswith("academics:profile-completed:"):
        return 25
    if activity_id.startswith("achievements:add:"):
        record = ctx["achievements"].get(activity_id.split(":", 2)[2])
        return int(record.xp_reward_amount) if record else None
    if activity_id.startswith("quest-reward:"):
        quest = ctx["quests"].get(activity_id.split(":", 1)[1])
        return int(quest.xp_reward) if quest else None
    if activity_id.startswith("achievement-unlock:"):
        defn = ctx["achievement_defs"].get(activity_id.split(":", 1)[1])
        return int(defn["rewardXP"]) if defn else None
    if activity_id.startswith("milestone-reward:"):
        from app.core.catalog import MILESTONE_DEFINITIONS
        defn = next((m for m in MILESTONE_DEFINITIONS if m["id"] == activity_id.split(":", 1)[1]), None)
        return int(defn["rewardXP"]) if defn else None
    return None


def migrate(db: Session, player: PlayerProfile, batch_id: str, payload: dict) -> dict:
    """First-login migration of pre-existing local data.

    Policy (spec section 17): import domain records through the same services
    used by the live API, letting the server re-derive every reward from its
    catalog. Client ledger amounts are cross-checked and reported, never
    trusted. Provisional demo awards that cannot be re-derived are skipped
    and listed. Unlocks are imported only when their conditions verify
    against replayed state. Local data is untouched by this endpoint —
    the client deletes it only after a successful acknowledgement."""
    existing = db.query(MigrationBatch).filter(MigrationBatch.player_id == player.id,
                                                MigrationBatch.client_batch_id == batch_id).one_or_none()
    if existing is not None:
        return {**existing.report, "duplicate": True}

    report: dict = {"batchId": batch_id, "imported": {}, "skipped": [], "rejected": [], "mismatches": [], "notes": []}

    def attempt(section: str, fn):
        try:
            with db.begin_nested():
                return fn()
        except AppError as exc:
            report["rejected"].append({"section": section, "error": exc.message})
            return None
        except Exception as exc:
            report["rejected"].append({"section": section, "error": f"{type(exc).__name__}: {exc}"[:300]})
            return None

    def upsert_list(section, records, handler):
        count = 0
        for rec in records or []:
            if attempt(section, lambda r=rec: handler(db, player, _dump_for(section, r))) is not None:
                count += 1
        report["imported"][section] = count

    def _dump_for(section, record):
        mapping = {
            "educationProfile": ac_schemas.EducationProfileIn, "gateProfile": gate_schemas.GateProfileIn,
            "gradingSchemes": ac_schemas.GradingSchemeIn, "academicTerms": ac_schemas.TermIn,
            "academicSubjects": ac_schemas.SubjectIn, "dsaProblems": dsa_schemas.ProblemIn,
            "dsaContests": dsa_schemas.ContestIn, "dsaSessions": dsa_schemas.SessionIn,
            "gateSubjects": gate_schemas.GateSubjectIn, "gateTopics": gate_schemas.GateTopicIn,
            "gateLectures": gate_schemas.LectureIn, "gateDpps": gate_schemas.DppIn,
            "gatePyqs": gate_schemas.PyqIn, "gateMocks": gate_schemas.MockIn,
            "gateRevisions": gate_schemas.RevisionIn, "achievementRecords": ach_schemas.AchievementRecordIn,
        }
        model = mapping.get(section)
        return model.model_validate(record).model_dump(by_alias=False) if model else dict(record)

    # 1) Education profile + grading schemes (subjects may reference schemes).
    edu = payload.get("educationProfile")
    if edu:
        attempt("educationProfile", lambda: academic_service.upsert_profile(db, player, _dump_for("educationProfile", edu)))
        report["imported"]["educationProfile"] = 1
    upsert_list("gradingSchemes", payload.get("gradingSchemes"), lambda db_, p_, d: _h_grading_scheme(db_, p_, {**d, "id": d.get("id")}))
    upsert_list("academicTerms", payload.get("academicTerms"),
                lambda db_, p_, d: academic_service.upsert_term(db_, p_, d))
    upsert_list("academicSubjects", payload.get("academicSubjects"),
                lambda db_, p_, d: academic_service.upsert_subject(db_, p_, d)[0])
    upsert_list("dsaProblems", payload.get("dsaProblems"), lambda db_, p_, d: dsa_service.upsert_problem(db_, p_, d, import_mode=True))
    upsert_list("dsaContests", payload.get("dsaContests"), lambda db_, p_, d: dsa_service.upsert_contest(db_, p_, d, import_mode=True))
    upsert_list("dsaSessions", payload.get("dsaSessions"), lambda db_, p_, d: dsa_service.upsert_session(db_, p_, d, import_mode=True))
    # GATE: profile, then subjects before dependent rows.
    if payload.get("gateProfile"):
        attempt("gateProfile", lambda: gate_service.upsert_profile(db, player, _dump_for("gateProfile", payload["gateProfile"])))
        report["imported"]["gateProfile"] = 1
    upsert_list("gateSubjects", payload.get("gateSubjects"), lambda db_, p_, d: gate_service.upsert_subject(db_, p_, d))
    upsert_list("gateTopics", payload.get("gateTopics"), lambda db_, p_, d: gate_service.upsert_topic(db_, p_, d))
    upsert_list("gateLectures", payload.get("gateLectures"), lambda db_, p_, d: gate_service.upsert_lecture(db_, p_, d))
    upsert_list("gateDpps", payload.get("gateDpps"), lambda db_, p_, d: gate_service.upsert_dpp(db_, p_, d))
    upsert_list("gatePyqs", payload.get("gatePyqs"), lambda db_, p_, d: gate_service.upsert_pyq(db_, p_, d))
    upsert_list("gateMocks", payload.get("gateMocks"), lambda db_, p_, d: gate_service.upsert_mock(db_, p_, d))
    upsert_list("gateRevisions", payload.get("gateRevisions"), lambda db_, p_, d: gate_service.upsert_revision(db_, p_, d))
    upsert_list("achievementRecords", payload.get("achievementRecords"), lambda db_, p_, d: records_service.upsert_record(db_, p_, d))

    # 2) Quests: preserve ids/contributions; validate reward against server expectations.
    from app.models.quest import QuestContribution, QuestInstance
    ctx_quests: dict[str, QuestInstance] = {}
    imported_quests = 0
    for rec in payload.get("quests") or []:
        def _import_quest(r=rec):
            qid = r.get("id")
            if not qid or db.query(QuestInstance).filter(QuestInstance.player_id == player.id, QuestInstance.id == qid).one_or_none():
                return None
            gk_existing_q = r.get("generationKey")
            if gk_existing_q and db.query(QuestInstance).filter(QuestInstance.player_id == player.id, QuestInstance.generation_key == gk_existing_q).one_or_none():
                # Server already generated this period's quest; the imported
                # copy is a duplicate of authoritative state — skip it.
                report["notes"].append({"questId": qid, "note": "generation-key-already-exists"})
                return None
            expected = _expected_quest_reward(r)
            reward = int(r.get("xpReward") or 0)
            if expected is not None and reward != expected:
                report["mismatches"].append({"questId": qid, "field": "xpReward", "client": reward, "server": expected})
                reward = expected
            created = _parse_ts_or_now(r.get("createdAt"))
            q = QuestInstance(
                id=qid, player_id=player.id, title=r.get("title", ""), description=r.get("description", "") or "",
                category=r.get("category", "system"), path_id=r.get("pathId"), objective_type=r.get("objectiveType", "COUNT_ACTIVITIES"),
                objective_filter=r.get("objectiveFilter"), target=int(r.get("target") or 1), current=0,
                xp_reward=reward, difficulty=r.get("difficulty", "easy"), status=r.get("status", "AVAILABLE"),
                start_date=_parse_ts_or_now(r.get("startDate") or r.get("createdAt")), expiration_date=_parse_or_none(r.get("expirationDate")),
                completion_date=_parse_or_none(r.get("completionDate")), claim_date=_parse_or_none(r.get("claimDate")),
                repeatability=r.get("repeatability", "once"), is_system_generated=bool(r.get("isSystemGenerated")),
                reward_claimed=bool(r.get("rewardClaimed")), generation_key=r.get("generationKey"),
                paused=bool((r.get("metadata") or {}).get("paused") == "1") if isinstance(r.get("metadata"), dict) else bool(r.get("paused")),
                schema_version=int(r.get("schemaVersion") or 1),
            )
            db.add(q)
            db.flush()
            total = 0
            for c in r.get("contributions") or []:
                cid = c.get("sourceActivityId")
                amt = int(c.get("amount") or 0)
                if cid and amt:
                    db.add(QuestContribution(id=new_id(), quest_id=q.id, player_id=player.id,
                                             source_activity_id=cid, amount=amt, created_at=utcnow()))
                    total += amt
            db.flush()
            if q.status == "CLAIMED":
                q.current = int(r.get("current") or min(int(q.target), total))
                if q.reward_claimed:
                    progression_service.award(db, player, activity_id=f"quest-reward:{q.id}", amount=int(q.xp_reward),
                                              path=q.path_id, source_type="quest", source_id=q.id,
                                              title=f"Quest reward: {q.title}", check_path_enabled=False,
                                              occurred_at=q.claim_date or q.completion_date)
            else:
                q.current = min(int(q.target), total)
            if q.claim_date is None and q.reward_claimed and q.status == "CLAIMED":
                pass
            ctx_quests[q.id] = q
            return q
        if attempt("quests", _import_quest) is not None:
            imported_quests += 1
    report["imported"]["quests"] = imported_quests

    # 3) Replay gamification events (dedupe makes replay over domain-import safe).
    gam = payload.get("gamification") or {}
    events = sorted(gam.get("recentEvents") or payload.get("events") or [],
                    key=lambda e: str(e.get("timestamp", "")))
    replayed = 0
    for ev in events:
        def _replay(e=ev):
            return event_service.process_event(
                db, player, ev_type=e.get("type", ""), source=e.get("source", "system"),
                source_activity_id=e.get("sourceActivityId", ""), occurred_at=e.get("timestamp") or utcnow(),
                metadata=e.get("metadata") or {}, event_id=e.get("id"), import_mode=True,
            )
        outcome = attempt("events", _replay)
        if outcome is not None and not outcome.get("duplicate"):
            replayed += 1
    report["imported"]["events"] = replayed

    # 4) Streak merge: union replayed active days with the client's recorded days.
    client_streak = gam.get("streak") or {}
    client_days = [d for d in (client_streak.get("activeDays") or []) if isinstance(d, str)]
    if client_days:
        from app.models.progression import PlayerStreak
        row = db.get(PlayerStreak, player.id)
        if row is None:
            row = PlayerStreak(player_id=player.id, current_streak=0, longest_streak=0, last_active_date=None, active_days=[])
            db.add(row)
        days = sorted(set(list(row.active_days or []) + client_days))
        longest, run = 0, 0
        prev = None
        from datetime import date as _date
        for d in days:
            cur = _date.fromisoformat(d)
            run = run + 1 if prev is not None and (cur - prev).days == 1 else 1
            longest = max(longest, run)
            prev = cur
        row.active_days = days[-1000:]
        row.longest_streak = max(int(row.longest_streak or 0), longest)
        if days:
            row.last_active_date = days[-1]
            # current = length of the run ending at the last recorded day
            run_len = 0
            prev = None
            for d in days:
                cur = _date.fromisoformat(d)
                run_len = run_len + 1 if prev is not None and (cur - prev).days == 1 else 1
                prev = cur
            row.current_streak = run_len if int(row.current_streak or 0) == 0 else max(int(row.current_streak), run_len) if days[-1] == row.last_active_date else int(row.current_streak or 0)
        db.flush()
        report["notes"].append("Streak active days merged from local history and replayed events (server-local dates recomputed in player timezone).")

    # 5) Unlocks: import only those whose conditions verify now; then evaluate for the rest.
    from app.core.catalog import ACHIEVEMENT_DEFINITIONS
    achievement_service.evaluate(db, player)  # derived unlocks first (idempotent)
    ctx = {
        "problems": {p.id: p for p in db.query(dsa_service.DsaProblem).filter(dsa_service.DsaProblem.player_id == player.id).all()},
        "achievements": {a.id: a for a in db.query(records_service.AchievementRecord).filter(records_service.AchievementRecord.player_id == player.id).all()},
        "quests": ctx_quests,
        "achievement_defs": {d["id"]: d for d in ACHIEVEMENT_DEFINITIONS},
    }
    imported_unlocks = 0
    for u in gam.get("achievementUnlocks") or []:
        defn = ctx["achievement_defs"].get(u.get("achievementId", ""))
        if defn is None:
            continue
        already = db.query(achievement_service.PlayerAchievementUnlock).filter(
            achievement_service.PlayerAchievementUnlock.player_id == player.id,
            achievement_service.PlayerAchievementUnlock.definition_id == defn["id"]).one_or_none()
        if already is None:
            report["skipped"].append({"kind": "achievement-unlock", "id": defn["id"],
                                      "reason": "condition not met by replayed server state"})
        else:
            imported_unlocks += 1
    report["imported"]["achievementUnlocksVerified"] = imported_unlocks

    # 6) Notifications (historical rows; read state preserved).
    from app.models.notification import Notification
    imported_notifs = 0
    for n in (payload.get("notifications") or [])[:1000]:
        def _import_notif(r=n):
            nid = r.get("id") or new_id()
            if db.query(Notification).filter(Notification.player_id == player.id, Notification.id == nid).one_or_none():
                return None
            row = Notification(
                id=nid, player_id=player.id, type=r.get("type", "system"), category=r.get("category", "system"),
                title=r.get("title", ""), description=r.get("description", "") or "", read=bool(r.get("read")),
                related_path=r.get("relatedPath"), related_quest_id=r.get("relatedQuestId"),
                related_achievement_id=r.get("relatedAchievementId"), route=r.get("route"),
            )
            created = _parse_or_none(r.get("createdAt"))
            if created is not None:
                row.created_at = created
            db.add(row)
            db.flush()
            return row
        if attempt("notifications", _import_notif) is not None:
            imported_notifs += 1
    report["imported"]["notifications"] = imported_notifs

    # 7) Ledger cross-check: compare client amounts to server catalog values; recompute totals.
    skipped_demo = 0
    for tx in (payload.get("progression") or {}).get("transactions") or []:
        activity_id = tx.get("activityId", "")
        expected = _expected_amount(activity_id, ctx)
        if expected is None:
            skipped_demo += 1
            continue
        client_amount = tx.get("amount")
        server_tx = progression_service.repo.earned_tx_by_activity(db, player.id, activity_id)
        if server_tx is not None and client_amount != int(server_tx.amount):
            report["mismatches"].append({"activityId": activity_id, "client": client_amount, "server": int(server_tx.amount)})
        elif server_tx is None:
            report["skipped"].append({"kind": "ledger", "id": activity_id, "reason": "activity not re-derivable from imported records"})
    report["skippedProvisionalTransactions"] = skipped_demo

    summary = progression_service.summary(db, player)
    report["xpRecomputedTotal"] = summary["globalXP"]

    batch_row = MigrationBatch(id=new_id(), player_id=player.id, client_batch_id=batch_id,
                               status="completed", report=report)
    db.add(batch_row)
    db.flush()
    return report


def _expected_quest_reward(rec: dict) -> int | None:
    """Server-catalog xpReward for a migrated quest record.

    Milestone quests match by exact generation key; daily/weekly quests by
    the template the date rotation selects (mirroring quest_service
    generation), falling back to a unique (path, objective, target, title)
    template match. Personal quests resolve from the server reward table.
    Returns None only when no catalog template can be identified."""
    from datetime import date as _date

    from app.core.catalog import DAILY_TEMPLATES, MILESTONE_QUEST_TEMPLATES, WEEKLY_TEMPLATES

    category = rec.get("category")
    if category == "personal":
        return int(PERSONAL_QUEST_REWARDS.get(rec.get("difficulty", "easy"), 20))
    gk = rec.get("generationKey") or ""
    if category == "milestone":
        for t in MILESTONE_QUEST_TEMPLATES:
            if gk == f"milestone:{t['key']}":
                return int(t["xpReward"])
        return None
    templates = (DAILY_TEMPLATES if category == "daily" else WEEKLY_TEMPLATES if category == "weekly" else {}).get(rec.get("pathId") or "") or []
    if not templates:
        return None
    parts = gk.split(":")
    if len(parts) == 3 and parts[0] == category:
        try:
            d = _date.fromisoformat(parts[2])
        except ValueError:
            d = None
        if d is not None:
            idx = (d.toordinal() % len(templates)) if category == "daily" else ((d.toordinal() // 7) % len(templates))
            t = templates[idx]
            if t["title"] == rec.get("title") and t["objectiveType"] == rec.get("objectiveType"):
                return int(t["xpReward"])
    matches = [
        t for t in templates
        if t["title"] == rec.get("title") and t["objectiveType"] == rec.get("objectiveType")
        and int(t["target"]) == int(rec.get("target") or 0)
    ]
    return int(matches[0]["xpReward"]) if len(matches) == 1 else None


def _parse_ts_or_now(value):
    dt = _parse_or_none(value)
    return dt or utcnow()


def _parse_or_none(value):
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None
