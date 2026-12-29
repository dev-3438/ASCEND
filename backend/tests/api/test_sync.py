from tests.conftest import auth_headers, create_player

H = lambda sub="u1": auth_headers(sub)


def _summary(client, sub="u1"):
    return client.get("/api/v1/progression/summary", headers=H(sub)).json()


def test_push_upsert_and_duplicate_op_replay(client):
    create_player(client, "u1", "astra")
    op = {"opId": "op-1", "entityType": "dsa_problem", "operation": "upsert", "entityId": "prob-1",
          "payload": {"id": "prob-1", "title": "Offline Problem", "platform": "LeetCode", "difficulty": "medium",
                      "topic": "DP", "status": "solved", "dateSolved": "2026-12-28", "attempts": 1}}
    r = client.post("/api/v1/sync/push", json={"operations": [op]}, headers=H())
    assert r.status_code == 200
    body = r.json()
    assert body["applied"] == 1
    assert _summary(client)["globalXP"] == 40  # 20 solve + 20 first-solve achievement
    # Exact replay of the same opId: duplicate ack, no second award
    r2 = client.post("/api/v1/sync/push", json={"operations": [op]}, headers=H())
    assert r2.json()["duplicates"] == 1
    assert _summary(client)["globalXP"] == 40


def test_partial_batch_failure_does_not_block_valid_ops(client):
    create_player(client, "u1", "astra")
    ops = [
        {"opId": "bad-1", "entityType": "dsa_problem", "operation": "upsert", "entityId": "x",
         "payload": {"id": "x", "title": "", "platform": "LeetCode", "difficulty": "easy", "status": "solved"}},
        {"opId": "ok-1", "entityType": "dsa_problem", "operation": "upsert", "entityId": "prob-9",
         "payload": {"id": "prob-9", "title": "Good One", "platform": "LeetCode", "difficulty": "easy",
                     "topic": "Arrays", "status": "solved", "dateSolved": "2026-12-29", "attempts": 1}},
    ]
    r = client.post("/api/v1/sync/push", json={"operations": ops}, headers=H())
    body = r.json()
    assert body["applied"] == 1 and body["rejected"] == 1
    results = {x["opId"]: x["status"] for x in body["results"]}
    assert results == {"bad-1": "rejected", "ok-1": "applied"}
    assert _summary(client)["globalXP"] == 30


def test_pull_cursor_and_tombstones(client):
    create_player(client, "u1", "astra")
    client.post("/api/v1/dsa/problems", json={
        "id": "prob-1", "title": "Pull Me", "platform": "LeetCode", "difficulty": "easy",
        "topic": "Arrays", "status": "attempted", "attempts": 1,
    }, headers=H())
    pull1 = client.get("/api/v1/sync/pull", headers=H()).json()
    assert "dsa_problem" in pull1["changes"]
    assert pull1["changes"]["dsa_problem"][0]["id"] == "prob-1"
    cursor = pull1["cursor"]
    pull2 = client.get(f"/api/v1/sync/pull?cursor={cursor}", headers=H()).json()
    assert "dsa_problem" not in pull2["changes"]
    assert pull2["progression_summary"]["playerId"]
    # Delete -> tombstone appears on next pull
    client.delete("/api/v1/dsa/problems/prob-1", headers=H())
    pull3 = client.get(f"/api/v1/sync/pull?cursor={cursor}", headers=H()).json()
    assert any(t["entityId"] == "prob-1" for t in pull3["tombstones"])


def test_migration_recomputes_xp_and_is_idempotent(client):
    create_player(client, "u1", "astra")
    payload = {
        "dsaProblems": [{"id": "mig-p1", "title": "Imported", "platform": "LeetCode", "difficulty": "hard",
                         "topic": "Graphs", "status": "solved", "dateSolved": "2026-12-20", "attempts": 2}],
        "dsaSessions": [{"id": "mig-s1", "date": "2026-12-21", "durationMinutes": 45,
                         "problemsAttempted": 5, "problemsSolved": 3, "topicsPracticed": ["Graphs"]}],
        "progression": {"transactions": [
            {"activityId": "dsa:problem-solved:mig-p1", "amount": 999},       # wrong client amount -> mismatch reported
            {"activityId": "dsa:practice-session:mig-s1", "amount": 10},
            {"activityId": "act-study-session-xyz", "amount": 10},             # demo award -> skipped provisional
        ]},
        "gamification": {"recentEvents": [], "achievementUnlocks": [], "streak": {"activeDays": ["2026-12-20", "2026-12-21"]}},
    }
    r = client.post("/api/v1/sync/migrate", json={"batchId": "batch-1", "payload": payload}, headers=H())
    assert r.status_code == 200
    report = r.json()
    # Server recomputed: hard solve 40 + session 10 + first-solve 20 + first-hard 60 + first-levelup 25 = 155
    assert report["xpRecomputedTotal"] == 155
    assert report["skippedProvisionalTransactions"] == 1
    assert any(m.get("activityId") == "dsa:problem-solved:mig-p1" for m in report["mismatches"])
    assert _summary(client)["globalXP"] == 155
    assert _summary(client)["longestStreak"] == 2
    # Re-running the same batch returns the duplicate report without re-awarding
    r2 = client.post("/api/v1/sync/migrate", json={"batchId": "batch-1", "payload": payload}, headers=H())
    assert r2.json()["duplicate"] is True
    assert _summary(client)["globalXP"] == 155


def test_offline_claim_rejected_until_server_sees_completion(client):
    create_player(client, "u1", "astra")
    # Personal quest exists only on the client after offline creation; server
    # must reject a claim for a quest it has never seen (no client trust).
    r = client.post("/api/v1/sync/push", json={"operations": [
        {"opId": "claim-1", "entityType": "personal_quest", "operation": "claim", "entityId": "nope-123", "payload": {}}
    ]}, headers=H())
    body = r.json()
    assert body["rejected"] == 1


def test_migration_profiles_imported_with_fields(client):
    create_player(client, "u1", "astra")
    payload = {
        "educationProfile": {"educationLevel": "undergraduate", "institutionName": "Migration Institute",
                             "programStructure": "semester", "courseName": "B.Tech CSE"},
        "gateProfile": {"paper": "CS", "examYear": 2027, "syllabusRule": "staged-credit", "targetScore": 70},
        "dsaProblems": [{"id": "mig-p2", "title": "Field Check", "platform": "Codeforces", "difficulty": "medium",
                         "topic": "Trees", "status": "solved", "dateSolved": "2026-12-15", "attempts": 3}],
        "dsaSessions": [{"id": "mig-s2", "date": "2026-12-16", "durationMinutes": 60,
                         "problemsAttempted": 7, "problemsSolved": 4, "topicsPracticed": ["Trees"]}],
    }
    r = client.post("/api/v1/sync/migrate", json={"batchId": "batch-profiles", "payload": payload}, headers=H())
    assert r.status_code == 200, r.text
    assert r.json()["imported"]["educationProfile"] == 1
    assert r.json()["imported"]["gateProfile"] == 1
    assert r.json()["imported"]["dsaSessions"] == 1
    profile = client.get("/api/v1/academics", headers=H()).json()["profile"]
    assert profile["institutionName"] == "Migration Institute"
    assert profile["courseName"] == "B.Tech CSE"
    gate_profile = client.get("/api/v1/gate", headers=H()).json()["profile"]
    assert gate_profile["paper"] == "CS" and gate_profile["examYear"] == 2027
    problems = client.get("/api/v1/dsa", headers=H()).json()["problems"]
    assert problems[0]["dateSolved"] == "2026-12-15" and problems[0]["attempts"] == 3
    sessions = client.get("/api/v1/dsa", headers=H()).json()["sessions"]
    assert sessions[0]["problemsAttempted"] == 7 and sessions[0]["problemsSolved"] == 4


def test_migration_quest_reward_tamper_corrected(client):
    from app.core.catalog import DAILY_TEMPLATES
    create_player(client, "u1", "astra")
    from datetime import date as _date
    templates = DAILY_TEMPLATES["gate"]
    d = _date(2026, 12, 20)
    template = templates[d.toordinal() % len(templates)]
    payload = {
        "quests": [{
            "id": "q-tamper", "generationKey": f"daily:gate:{d.isoformat()}", "category": "daily",
            "pathId": "gate", "title": template["title"], "objectiveType": template["objectiveType"],
            "target": template["target"], "difficulty": template["difficulty"], "status": "AVAILABLE",
            "xpReward": 9999,
        }],
    }
    r = client.post("/api/v1/sync/migrate", json={"batchId": "batch-tamper", "payload": payload}, headers=H())
    assert r.status_code == 200, r.text
    mismatches = r.json()["mismatches"]
    assert any(m.get("questId") == "q-tamper" and m.get("server") == template["xpReward"] for m in mismatches)
    quests = client.get("/api/v1/quests?category=daily", headers=H()).json()["items"]
    imported = [q for q in quests if q["id"] == "q-tamper"]
    assert imported and imported[0]["xpReward"] == template["xpReward"]
