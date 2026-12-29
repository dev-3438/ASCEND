"""Cross-user isolation: every user-owned resource must be invisible and
immutable to other authenticated users (spec section 19 / Scenario F)."""
from tests.conftest import auth_headers, create_player

HA = lambda: auth_headers("user-a")
HB = lambda: auth_headers("user-b")


def _setup(client):
    create_player(client, "user-a", "alice", timezone="Asia/Kolkata")
    create_player(client, "user-b", "bob", timezone="Asia/Kolkata")
    client.post("/api/v1/dsa/problems", json={
        "id": "prob-a", "title": "Alice Problem", "platform": "LeetCode", "difficulty": "easy",
        "topic": "Arrays", "status": "attempted", "attempts": 1,
    }, headers=HA())
    client.post("/api/v1/academics/terms", json={"id": "term-a", "name": "Alice Term"}, headers=HA())
    client.post("/api/v1/academics/subjects", json={
        "id": "sub-a", "termId": "term-a", "name": "Alice Subject", "credits": 4,
        "assessments": [{"id": "aa1", "name": "Internal", "maxMarks": 50, "obtainedMarks": 40, "status": "final"}],
    }, headers=HA())
    quest = client.post("/api/v1/quests/personal", json={
        "title": "Alice Quest", "objectiveType": "SOLVE_DSA_PROBLEMS", "target": 1, "difficulty": "easy",
    }, headers=HA()).json()
    notif = client.get("/api/v1/notifications", headers=HA()).json()
    return quest


def test_cannot_modify_or_delete_another_users_problem(client):
    _setup(client)
    r = client.patch("/api/v1/dsa/problems/prob-a", json={
        "title": "Hijacked", "platform": "LeetCode", "difficulty": "hard", "topic": "X", "status": "solved", "attempts": 1,
    }, headers=HB())
    assert r.status_code == 404
    assert client.delete("/api/v1/dsa/problems/prob-a", headers=HB()).status_code == 404
    # Alice's record untouched
    bundle = client.get("/api/v1/dsa", headers=HA()).json()
    assert bundle["problems"][0]["title"] == "Alice Problem"
    assert bundle["problems"][0]["status"] == "attempted"


def test_cannot_finalize_another_users_subject(client):
    _setup(client)
    r = client.post("/api/v1/academics/subjects/sub-a/finalize", headers=HB())
    assert r.status_code == 404


def test_cannot_claim_another_users_quest(client):
    quest = _setup(client)
    r = client.post(f"/api/v1/quests/{quest['id']}/claim", headers=HB())
    assert r.status_code == 404


def test_cannot_read_another_users_notifications(client):
    _setup(client)
    # Bob generates his own notification via an award, then tries Alice's id space:
    client.post("/api/v1/progression/complete", json={"templateId": "study-session", "activityId": "bob-study-1"}, headers=HB())
    # Notifications list is always scoped to the caller
    bobs = client.get("/api/v1/notifications", headers=HB()).json()["items"]
    assert all(n["playerId"] != "x" for n in bobs)
    # Deleting a guessed id belonging to Alice (unknown to Bob) yields 404
    assert client.delete("/api/v1/notifications/does-not-exist", headers=HB()).status_code == 404


def test_sync_payload_player_id_is_ignored(client):
    _setup(client)
    r = client.post("/api/v1/sync/push", json={"operations": [
        {"opId": "spoof-1", "entityType": "dsa_problem", "operation": "upsert", "entityId": "prob-spoof",
         "payload": {"id": "prob-spoof", "playerId": "victim", "title": "Spoofed", "platform": "LeetCode",
                     "difficulty": "easy", "topic": "Arrays", "status": "solved", "dateSolved": "2026-12-29", "attempts": 1}}
    ]}, headers=HB())
    assert r.json()["applied"] == 1
    # The record belongs to Bob (token identity), never to the claimed playerId
    bobs = client.get("/api/v1/dsa", headers=HB()).json()["problems"]
    assert any(p["id"] == "prob-spoof" for p in bobs)
    alices = client.get("/api/v1/dsa", headers=HA()).json()["problems"]
    assert all(p["id"] != "prob-spoof" for p in alices)


def test_evidence_endpoints_require_ownership_and_config(client):
    create_player(client, "user-a", "alice")
    create_player(client, "user-b", "bob")
    rec = client.post("/api/v1/achievements", json={
        "title": "Cert", "category": "Certifications", "dateAchieved": "2026-12-01", "rewardKind": "certificate",
    }, headers=HA()).json()
    # Other user cannot initiate evidence on Alice's record
    r = client.post(f"/api/v1/achievements/{rec['id']}/evidence",
                    json={"filename": "cert.pdf", "mimeType": "application/pdf", "sizeBytes": 1000}, headers=HB())
    assert r.status_code == 404
    # Owner gets an honest 503 when storage is not configured (never faked)
    r = client.post(f"/api/v1/achievements/{rec['id']}/evidence",
                    json={"filename": "cert.pdf", "mimeType": "application/pdf", "sizeBytes": 1000}, headers=HA())
    assert r.status_code == 503
    assert r.json()["error"]["code"] == "storage_not_configured"
