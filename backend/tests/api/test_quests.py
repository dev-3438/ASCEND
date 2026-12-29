from tests.conftest import auth_headers, create_player

H = lambda sub="u1": auth_headers(sub)


def _solve(client, pid, sub="u1", difficulty="easy"):
    return client.post("/api/v1/dsa/problems", json={
        "id": pid, "title": f"Problem {pid}", "platform": "LeetCode", "difficulty": difficulty,
        "topic": "Arrays", "status": "solved", "dateSolved": "2026-12-29", "attempts": 1,
    }, headers=H(sub))


def _quests(client, sub="u1", category=None):
    url = "/api/v1/quests" + (f"?category={category}" if category else "")
    return client.get(url, headers=H(sub)).json()["items"]


def test_generation_one_daily_per_enabled_path_idempotent(client):
    create_player(client, "u1", "astra")
    first = _quests(client, category="daily")
    assert len(first) == 4  # academics, dsa, gate, achievements
    again = _quests(client, category="daily")
    assert len(again) == 4  # restart-safe: generation keys prevent duplicates


def test_personal_quest_progress_and_claim_once(client):
    create_player(client, "u1", "astra")
    r = client.post("/api/v1/quests/personal", json={
        "title": "Solve 2 problems", "objectiveType": "SOLVE_DSA_PROBLEMS",
        "target": 2, "difficulty": "easy", "pathId": "dsa",
    }, headers=H())
    assert r.status_code == 201
    quest = r.json()
    assert quest["xpReward"] == 20  # controlled easy tier
    qid = quest["id"]
    # Claim before completion is rejected
    assert client.post(f"/api/v1/quests/{qid}/claim", headers=H()).status_code == 422
    _solve(client, "p-a")
    _solve(client, "p-b")
    quest = client.get(f"/api/v1/quests/{qid}", headers=H()).json()
    assert quest["status"] == "COMPLETED" and quest["current"] == 2
    r = client.post(f"/api/v1/quests/{qid}/claim", headers=H())
    assert r.status_code == 200 and r.json()["xpAwarded"] == 20
    # Double claim rejected (409)
    assert client.post(f"/api/v1/quests/{qid}/claim", headers=H()).status_code == 409
    # Global XP: 2 easy solves (20) + first-solve achievement (20) + quest reward (20) + quest-claimed achievement (30)
    summary = client.get("/api/v1/progression/summary", headers=H()).json()
    assert summary["globalXP"] == 90


def test_at_most_three_active_personal_quests(client):
    create_player(client, "u1", "astra")
    for i in range(3):
        r = client.post("/api/v1/quests/personal", json={
            "title": f"Q{i}", "objectiveType": "SOLVE_DSA_PROBLEMS", "target": 1, "difficulty": "easy",
        }, headers=H())
        assert r.status_code == 201
    r = client.post("/api/v1/quests/personal", json={
        "title": "Q4", "objectiveType": "SOLVE_DSA_PROBLEMS", "target": 1, "difficulty": "easy",
    }, headers=H())
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "personal-quest-limit"


def test_paused_quest_receives_no_progress(client):
    create_player(client, "u1", "astra")
    qid = client.post("/api/v1/quests/personal", json={
        "title": "Paused", "objectiveType": "SOLVE_DSA_PROBLEMS", "target": 1, "difficulty": "easy", "pathId": "dsa",
    }, headers=H()).json()["id"]
    assert client.post(f"/api/v1/quests/{qid}/pause", headers=H()).status_code == 200
    _solve(client, "p-x")
    assert client.get(f"/api/v1/quests/{qid}", headers=H()).json()["current"] == 0
    assert client.post(f"/api/v1/quests/{qid}/resume", headers=H()).status_code == 200
    _solve(client, "p-y")
    assert client.get(f"/api/v1/quests/{qid}", headers=H()).json()["status"] == "COMPLETED"


def test_expired_quest_cannot_be_claimed(client, db_session):
    from app.models.quest import QuestInstance
    from datetime import datetime, timedelta, timezone
    create_player(client, "u1", "astra")
    qid = client.post("/api/v1/quests/personal", json={
        "title": "Expire me", "objectiveType": "SOLVE_DSA_PROBLEMS", "target": 1, "difficulty": "easy", "pathId": "dsa",
    }, headers=H()).json()["id"]
    _solve(client, "p-z")
    # Force expiry in the past (simulates end-of-day passing)
    q = db_session.query(QuestInstance).filter(QuestInstance.id == qid).one()
    q.expiration_date = datetime.now(timezone.utc) - timedelta(hours=1)
    db_session.commit()
    r = client.post(f"/api/v1/quests/{qid}/claim", headers=H())
    assert r.status_code == 422


def test_cancelled_quest_cannot_progress_or_claim(client):
    create_player(client, "u1", "astra")
    qid = client.post("/api/v1/quests/personal", json={
        "title": "Cancel me", "objectiveType": "SOLVE_DSA_PROBLEMS", "target": 1, "difficulty": "easy", "pathId": "dsa",
    }, headers=H()).json()["id"]
    assert client.post(f"/api/v1/quests/{qid}/cancel", headers=H()).status_code == 200
    _solve(client, "p-c")
    q = client.get(f"/api/v1/quests/{qid}", headers=H()).json()
    assert q["status"] == "CANCELLED" and q["current"] == 0
    assert client.post(f"/api/v1/quests/{qid}/claim", headers=H()).status_code == 422


def test_editing_objective_resets_progress(client):
    create_player(client, "u1", "astra")
    qid = client.post("/api/v1/quests/personal", json={
        "title": "Switchable", "objectiveType": "SOLVE_DSA_PROBLEMS", "target": 5, "difficulty": "easy", "pathId": "dsa",
    }, headers=H()).json()["id"]
    _solve(client, "p-1")
    assert client.get(f"/api/v1/quests/{qid}", headers=H()).json()["current"] == 1
    r = client.patch(f"/api/v1/quests/{qid}", json={"objectiveType": "COMPLETE_LECTURES", "pathId": "gate"}, headers=H())
    assert r.status_code == 200
    q = r.json()
    assert q["current"] == 0 and q["contributions"] == []  # no silently incompatible progress


def test_daily_template_progress_from_real_activity(client):
    # Whatever today's DSA daily template is, completing its objective via
    # real records should progress it. Use sessions->solve pattern independent
    # of rotation: 'Complete a practice session' has objective COMPLETE_STUDY_SESSIONS.
    create_player(client, "u1", "astra")
    dailies = [q for q in _quests(client, category="daily") if q["pathId"] == "dsa"]
    assert len(dailies) == 1
    daily = dailies[0]
    if daily["objectiveType"] == "COMPLETE_STUDY_SESSIONS":
        client.post("/api/v1/dsa/sessions", json={"id": "sess-1", "date": "2026-12-29", "durationMinutes": 30,
                                                  "problemsAttempted": 2, "problemsSolved": 1}, headers=H())
    elif daily["objectiveType"] == "SOLVE_DSA_PROBLEMS":
        for i in range(daily["target"]):
            _solve(client, f"dp-{i}", difficulty="hard" if (daily.get("objectiveFilter") or {}).get("difficulty") == "hard" else "easy")
    after = client.get(f"/api/v1/quests/{daily['id']}", headers=H()).json()
    assert after["status"] == "COMPLETED"
