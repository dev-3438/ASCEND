"""DSA module service. Award rules mirror the client exactly (Phase 3):
solve awards by difficulty; revision awards capped at 3/problem; contest
award only when problems were attempted; invalidating/deleting reverses
solve + revision awards via compensating ledger rows."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.catalog import DSA_XP_REWARDS, MAX_REVISION_REWARDS_PER_PROBLEM
from app.core.exceptions import conflict, not_found, validation

def _assert_id_free(db: Session, model, entity_id: str | None, player_id: str) -> None:
    """Client-generated IDs double as PKs; never let one account squat
    another account's ID (collision surfaces as a clean 409, not a 500)."""
    if entity_id:
        row = db.get(model, entity_id)
        if row is not None and row.player_id != player_id:
            raise conflict("entity-id-conflict", "An entity with this ID already exists under another account.")

from app.models.base import new_id
from app.models.dsa import DsaContest, DsaHistoryEvent, DsaPracticeSession, DsaProblem
from app.models.player import PlayerProfile
from app.repositories.base import add_tombstone, get_owned
from app.services import event_service, progression_service


def is_solved(status: str) -> bool:
    return status in ("solved", "revisited")


def problem_solved_activity_id(pid: str) -> str:
    return f"dsa:problem-solved:{pid}"


def problem_revision_activity_id(pid: str, n: int) -> str:
    return f"dsa:problem-revisited:{pid}:{n}"


def contest_activity_id(cid: str) -> str:
    return f"dsa:contest-milestone:{cid}"


def session_activity_id(sid: str) -> str:
    return f"dsa:practice-session:{sid}"


def _normalize(s: str) -> str:
    return " ".join(str(s or "").strip().lower().split()).rstrip("/")


def _duplicate(db: Session, player_id: str, data: dict, exclude_id: str | None):
    title_key = _normalize(data.get("title", ""))
    platform_key = _normalize(data.get("platform", ""))
    url_key = _normalize(data.get("url") or "")
    rows = db.query(DsaProblem).filter(DsaProblem.player_id == player_id).all()
    for r in rows:
        if exclude_id and r.id == exclude_id:
            continue
        if url_key and r.url and _normalize(r.url) == url_key:
            return r
        if _normalize(r.title) == title_key and _normalize(r.platform) == platform_key:
            return r
    return None


def _hist(db, player_id, type_, title, description, entity_type, entity_id):
    db.add(DsaHistoryEvent(id=new_id(), player_id=player_id, type=type_, title=title,
                           description=description, entity_type=entity_type, entity_id=entity_id))
    db.flush()


def _try_award(db, player, **kw):
    """Mirror client: a disabled-path rejection silently skips the award;
    the record and its gamification event still happen."""
    try:
        outcome = progression_service.award(db, player, **kw)
    except Exception as exc:
        from app.core.exceptions import AppError
        if isinstance(exc, AppError) and exc.details.get("reason") == "path-disabled":
            return None
        raise
    if outcome is not None and not outcome.duplicate:
        from app.services import quest_service
        quest_service.apply_award_side_effects(db, player, outcome)
    return outcome


def _award_solved(db, player, problem: DsaProblem):
    amount = int(DSA_XP_REWARDS[problem.difficulty])
    _try_award(db, player, activity_id=problem_solved_activity_id(problem.id), amount=amount,
               path="dsa", source_type="dsa-problem", source_id=problem.id,
               title=f"Solve {problem.difficulty} DSA problem",
               description=f"{problem.title} ({problem.platform}) marked solved.")
    event_service.process_event(db, player, ev_type="DSA_PROBLEM_SOLVED", source="dsa",
                                source_activity_id=problem_solved_activity_id(problem.id),
                                occurred_at=problem.date_solved or problem.updated_at,
                                metadata={"difficulty": problem.difficulty, "topic": problem.topic})


def _problem_reward_ids(problem: DsaProblem) -> list[str]:
    ids = [problem_solved_activity_id(problem.id)]
    for i in range(1, int(problem.revision_count or 0) + 1):
        ids.append(problem_revision_activity_id(problem.id, i))
    return ids


def _problem_xp_total(problem: DsaProblem) -> int:
    return int(DSA_XP_REWARDS[problem.difficulty]) + min(int(problem.revision_count or 0), MAX_REVISION_REWARDS_PER_PROBLEM) * int(DSA_XP_REWARDS["revision"])


def _reverse_problem(db, player, problem: DsaProblem, label: str):
    ids = _problem_reward_ids(problem)
    _, total = progression_service.reverse(db, player, ids)
    event_service.emit_reversal(db, player, source="dsa", source_activity_ids=ids,
                                xp_amount=_problem_xp_total(problem) if total == 0 else total)


def upsert_problem(db: Session, player: PlayerProfile, data: dict, import_mode: bool = False, must_exist: bool = False) -> DsaProblem:
    pid = data.get("id")
    existing = None
    if pid:
        existing = db.query(DsaProblem).filter(DsaProblem.player_id == player.id, DsaProblem.id == pid).one_or_none()
        if existing is not None and data.get("player_id") and data["player_id"] != player.id:
            raise validation("Payload playerId does not match the authenticated player.")
    if must_exist and existing is None:
        raise not_found("Problem")
    if existing is None and pid:
        _assert_id_free(db, DsaProblem, pid, player.id)
    dup = _duplicate(db, player.id, data, exclude_id=pid if existing else None)
    if dup is not None:
        raise conflict("duplicate-problem", f"Looks like a duplicate of \u201c{dup.title}\u201d ({dup.platform}).")
    fields = {
        "title": str(data.get("title", "")).strip(), "platform": str(data.get("platform", "")).strip(),
        "url": (data.get("url") or None), "difficulty": data.get("difficulty", "easy"),
        "topic": data.get("topic", "") or "", "subtopic": data.get("subtopic", "") or "",
        "date_solved": data.get("date_solved"), "time_taken_minutes": data.get("time_taken_minutes"),
        "notes": data.get("notes", "") or "", "solution_reference": data.get("solution_reference", "") or "",
        "status": data.get("status", "attempted"), "attempts": int(data.get("attempts") or 0),
    }
    if not fields["title"] or not fields["platform"]:
        raise validation("Title and platform are required.")
    if existing is None:
        problem = DsaProblem(id=pid or new_id(), player_id=player.id, revision_count=0, **fields)
        db.add(problem)
        db.flush()
        _hist(db, player.id, "problem-solved" if is_solved(problem.status) else "problem-created",
              "Problem solved" if is_solved(problem.status) else "Problem recorded",
              f"{problem.title} ({problem.platform} \u00b7 {problem.difficulty} \u00b7 {problem.topic}) — {problem.status}.",
              "problem", problem.id)
        if is_solved(problem.status):
            _award_solved(db, player, problem)
        return problem
    was_solved = is_solved(existing.status)
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    now_solved = is_solved(existing.status)
    if not was_solved and now_solved:
        _hist(db, player.id, "problem-solved", "Problem solved", f"{existing.title} was marked solved.", "problem", existing.id)
        _award_solved(db, player, existing)
    elif was_solved and not now_solved:
        _hist(db, player.id, "problem-invalidated", "Solve invalidated", f"{existing.title} moved to {existing.status}; its solve reward was reversed.", "problem", existing.id)
        _reverse_problem(db, player, existing, "Problem solve invalidated")
    else:
        _hist(db, player.id, "problem-updated", "Problem updated", f"{existing.title} details were edited. Editing never awards XP.", "problem", existing.id)
    return existing


def delete_problem(db: Session, player: PlayerProfile, problem_id: str) -> None:
    problem = get_owned(db, DsaProblem, player.id, problem_id, "Problem")
    _hist(db, player.id, "problem-deleted", "Problem deleted",
          f"{problem.title} was deleted. Its XP rewards were reversed; this history entry is preserved.", "problem", problem.id)
    _reverse_problem(db, player, problem, "Problem deleted")
    add_tombstone(db, player.id, "dsa_problem", problem.id)
    db.delete(problem)
    db.flush()


def record_revision(db: Session, player: PlayerProfile, problem_id: str) -> DsaProblem:
    problem = get_owned(db, DsaProblem, player.id, problem_id, "Problem")
    if not is_solved(problem.status):
        raise validation("Only a solved problem can be logged as revisited. Mark it solved first.")
    problem.status = "revisited"
    problem.revision_count = int(problem.revision_count or 0) + 1
    db.flush()
    _hist(db, player.id, "problem-revisited", "Problem revisited",
          f"{problem.title} revision #{problem.revision_count} was documented.", "problem", problem.id)
    if problem.revision_count <= MAX_REVISION_REWARDS_PER_PROBLEM:
        _try_award(db, player, activity_id=problem_revision_activity_id(problem.id, problem.revision_count),
                   amount=int(DSA_XP_REWARDS["revision"]), path="dsa", source_type="dsa-revision",
                   source_id=problem.id, title="Revisit and document a solution",
                   description=f"{problem.title} revision #{problem.revision_count} documented.")
        event_service.process_event(db, player, ev_type="DSA_PROBLEM_REVISED", source="dsa",
                                    source_activity_id=problem_revision_activity_id(problem.id, problem.revision_count),
                                    occurred_at=problem.updated_at, metadata={"difficulty": problem.difficulty})
    return problem


def upsert_contest(db: Session, player: PlayerProfile, data: dict, import_mode: bool = False, must_exist: bool = False) -> DsaContest:
    cid = data.get("id")
    existing = db.query(DsaContest).filter(DsaContest.player_id == player.id, DsaContest.id == cid).one_or_none() if cid else None
    if must_exist and existing is None:
        raise not_found("Contest")
    if existing is None and cid:
        _assert_id_free(db, DsaContest, cid, player.id)
    fields = {
        "name": str(data.get("name", "")).strip(), "platform": str(data.get("platform", "")).strip(),
        "date": data.get("date", "") or "", "problems_attempted": int(data.get("problems_attempted") or 0),
        "problems_solved": int(data.get("problems_solved") or 0), "rank": data.get("rank"),
        "rating_before": data.get("rating_before"), "rating_after": data.get("rating_after"),
        "notes": data.get("notes", "") or "",
    }
    if not fields["name"] or not fields["platform"] or not fields["date"]:
        raise validation("Contest name, platform and date are required.")
    if fields["problems_solved"] > fields["problems_attempted"]:
        raise validation("Problems solved cannot exceed problems attempted.")
    if existing is None:
        contest = DsaContest(id=cid or new_id(), player_id=player.id, **fields)
        db.add(contest)
        db.flush()
        _hist(db, player.id, "contest-created", "Contest recorded",
              f"{contest.name} ({contest.platform}): {contest.problems_solved}/{contest.problems_attempted} solved.", "contest", contest.id)
        if contest.problems_attempted > 0:
            _try_award(db, player, activity_id=contest_activity_id(contest.id), amount=int(DSA_XP_REWARDS["contestMilestone"]),
                       path="dsa", source_type="dsa-contest", source_id=contest.id,
                       title="Complete a coding contest", description=f"{contest.name} recorded.")
            event_service.process_event(db, player, ev_type="DSA_CONTEST_COMPLETED", source="dsa",
                                        source_activity_id=contest_activity_id(contest.id),
                                        occurred_at=contest.date, metadata={"kind": "contest"})
        return contest
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    _hist(db, player.id, "contest-updated", "Contest updated", f"{existing.name} details were edited.", "contest", existing.id)
    return existing


def delete_contest(db: Session, player: PlayerProfile, contest_id: str) -> None:
    contest = get_owned(db, DsaContest, player.id, contest_id, "Contest")
    _hist(db, player.id, "contest-deleted", "Contest deleted", f"{contest.name} was deleted.", "contest", contest.id)
    _, total = progression_service.reverse(db, player, [contest_activity_id(contest.id)])
    if total:
        event_service.emit_reversal(db, player, source="dsa", source_activity_ids=[contest_activity_id(contest.id)], xp_amount=total)
    add_tombstone(db, player.id, "dsa_contest", contest.id)
    db.delete(contest)
    db.flush()


def upsert_session(db: Session, player: PlayerProfile, data: dict, import_mode: bool = False, must_exist: bool = False) -> DsaPracticeSession:
    sid = data.get("id")
    existing = db.query(DsaPracticeSession).filter(DsaPracticeSession.player_id == player.id, DsaPracticeSession.id == sid).one_or_none() if sid else None
    if must_exist and existing is None:
        raise not_found("Practice session")
    if existing is None and sid:
        _assert_id_free(db, DsaPracticeSession, sid, player.id)
    fields = {
        "date": data.get("date", "") or "", "duration_minutes": int(data.get("duration_minutes") or 0),
        "topics_practiced": list(data.get("topics_practiced") or []),
        "problems_attempted": int(data.get("problems_attempted") or 0),
        "problems_solved": int(data.get("problems_solved") or 0),
        "notes": data.get("notes", "") or "",
    }
    if not fields["date"] or fields["duration_minutes"] <= 0:
        raise validation("Session date and a positive duration are required.")
    if fields["problems_solved"] > fields["problems_attempted"]:
        raise validation("Problems solved cannot exceed problems attempted.")
    if existing is None:
        session = DsaPracticeSession(id=sid or new_id(), player_id=player.id, **fields)
        db.add(session)
        db.flush()
        _hist(db, player.id, "session-created", "Practice session logged",
              f"{session.duration_minutes} min on {session.date}: {session.problems_solved}/{session.problems_attempted} solved.", "session", session.id)
        _try_award(db, player, activity_id=session_activity_id(session.id), amount=int(DSA_XP_REWARDS["practiceSession"]),
                   path="dsa", source_type="dsa-session", source_id=session.id,
                   title="Complete a DSA practice session", description=f"Practice session on {session.date} logged.")
        event_service.process_event(db, player, ev_type="DSA_PRACTICE_SESSION_COMPLETED", source="dsa",
                                    source_activity_id=session_activity_id(session.id),
                                    occurred_at=session.date, metadata={"kind": "dsa-session"})
        return session
    for k, v in fields.items():
        setattr(existing, k, v)
    db.flush()
    _hist(db, player.id, "session-updated", "Practice session updated", "Session details were edited.", "session", existing.id)
    return existing


def delete_session(db: Session, player: PlayerProfile, session_id: str) -> None:
    session = get_owned(db, DsaPracticeSession, player.id, session_id, "Session")
    _hist(db, player.id, "session-deleted", "Practice session deleted", "Session was deleted.", "session", session.id)
    _, total = progression_service.reverse(db, player, [session_activity_id(session.id)])
    if total:
        event_service.emit_reversal(db, player, source="dsa", source_activity_ids=[session_activity_id(session.id)], xp_amount=total)
    add_tombstone(db, player.id, "dsa_session", session.id)
    db.delete(session)
    db.flush()


def statistics(db: Session, player_id: str) -> dict:
    problems = db.query(DsaProblem).filter(DsaProblem.player_id == player_id).all()
    solved = [p for p in problems if is_solved(p.status)]
    by_difficulty = {"easy": 0, "medium": 0, "hard": 0}
    for p in solved:
        by_difficulty[p.difficulty] = by_difficulty.get(p.difficulty, 0) + 1
    return {
        "totalProblems": len(problems),
        "solvedProblems": len(solved),
        "attemptedProblems": sum(1 for p in problems if p.status == "attempted"),
        "unsolvedProblems": sum(1 for p in problems if p.status == "unsolved"),
        "revisitedProblems": sum(1 for p in problems if p.status == "revisited"),
        "byDifficulty": by_difficulty,
        "solveRate": (len(solved) / len(problems)) if problems else None,
    }
