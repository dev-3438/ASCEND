import time

import jwt

from tests.conftest import TEST_SECRET, auth_headers, create_player, make_token


def test_missing_token_rejected(client):
    r = client.get("/api/v1/progression/summary")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "unauthenticated"


def test_invalid_signature_rejected(client):
    bad = make_token("user-x", secret="attacker-secret-attacker-secret-12")
    r = client.get("/api/v1/progression/summary", headers={"Authorization": f"Bearer {bad}"})
    assert r.status_code == 401


def test_expired_token_rejected_with_code(client):
    tok = make_token("user-x", exp_offset=-10)
    r = client.get("/api/v1/progression/summary", headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "token_expired"


def test_wrong_audience_rejected(client):
    tok = make_token("user-x", aud="anon")
    r = client.get("/api/v1/progression/summary", headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 401


def test_missing_subject_rejected(client):
    tok = jwt.encode({"aud": "authenticated", "exp": int(time.time()) + 600}, TEST_SECRET, algorithm="HS256")
    r = client.get("/api/v1/progression/summary", headers={"Authorization": f"Bearer {tok}"})
    assert r.status_code == 401


def test_no_player_profile_is_structured_404(client):
    r = client.get("/api/v1/progression/summary", headers=auth_headers("ghost"))
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "player_not_created"


def test_username_uniqueness(client):
    create_player(client, "u1", "astra")
    r = client.post("/api/v1/player", json={"username": "astra"}, headers=auth_headers("u2"))
    assert r.status_code == 409
    assert r.json()["error"]["code"] == "username-taken"


def test_me_endpoint_returns_token_identity(client):
    player = create_player(client, "u1", "astra")
    r = client.get("/api/v1/auth/me", headers=auth_headers("u1"))
    assert r.status_code == 200
    assert r.json()["userId"] == "u1"
    assert r.json()["player"]["id"] == player["id"]


def test_arbitrary_xp_submission_rejected(client):
    create_player(client, "u1", "astra")
    # Module templates must go through module endpoints (server validates eligibility)
    r = client.post("/api/v1/progression/complete",
                    json={"templateId": "dsa-hard", "activityId": "cheat-1", "amount": 99999},
                    headers=auth_headers("u1"))
    assert r.status_code == 422
    # Catalog amount is server-side even if the client includes an amount field
    r = client.post("/api/v1/progression/complete",
                    json={"templateId": "study-session", "activityId": "study-1", "amount": 99999},
                    headers=auth_headers("u1"))
    assert r.status_code == 200
    assert r.json()["transaction"]["amount"] == 10


def test_forged_event_rejected(client):
    create_player(client, "u1", "astra")
    r = client.post("/api/v1/sync/events",
                    json={"id": "evt-forge", "type": "DSA_PROBLEM_SOLVED", "source": "dsa",
                          "sourceActivityId": "dsa:problem-solved:fake", "timestamp": "2026-12-29T10:00:00Z",
                          "metadata": {"xpAmount": 1000}},
                    headers=auth_headers("u1"))
    assert r.status_code == 422
    summary = client.get("/api/v1/progression/summary", headers=auth_headers("u1")).json()
    assert summary["globalXP"] == 0


def test_custom_validated_event_accepted_without_xp(client):
    create_player(client, "u1", "astra")
    r = client.post("/api/v1/sync/events",
                    json={"id": "evt-custom", "type": "CUSTOM_VALIDATED_OBJECTIVE", "source": "system",
                          "sourceActivityId": "custom-step:1", "timestamp": "2026-12-29T10:00:00Z",
                          "metadata": {"xpAmount": 5000}},
                    headers=auth_headers("u1"))
    assert r.status_code == 201
    assert r.json()["duplicate"] is False
    summary = client.get("/api/v1/progression/summary", headers=auth_headers("u1")).json()
    assert summary["globalXP"] == 0  # client xpAmount ignored
    # Replay is a duplicate, not a reprocess
    r2 = client.post("/api/v1/sync/events",
                     json={"id": "evt-custom", "type": "CUSTOM_VALIDATED_OBJECTIVE", "source": "system",
                           "sourceActivityId": "custom-step:1", "timestamp": "2026-12-29T10:00:00Z"},
                     headers=auth_headers("u1"))
    assert r2.json()["duplicate"] is True


def test_account_deletion_cascades_and_frees_username(client):
    create_player(client, "u1", "astra")
    client.post("/api/v1/dsa/problems", json={
        "id": "prob-1", "title": "To Delete", "platform": "LeetCode", "difficulty": "easy",
        "topic": "Arrays", "status": "solved", "dateSolved": "2026-12-29", "attempts": 1,
    }, headers=auth_headers("u1"))
    r = client.delete("/api/v1/player/me", headers=auth_headers("u1"))
    assert r.status_code == 200
    # Player is gone (summary now 404s with the structured code)
    r = client.get("/api/v1/progression/summary", headers=auth_headers("u1"))
    assert r.status_code == 404 and r.json()["error"]["code"] == "player_not_created"
    # Username is reusable by a fresh account
    create_player(client, "u2", "astra")
    summary = client.get("/api/v1/progression/summary", headers=auth_headers("u2")).json()
    assert summary["globalXP"] == 0
