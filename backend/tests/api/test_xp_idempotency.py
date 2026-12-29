from tests.conftest import auth_headers, create_player

H = lambda sub="u1": auth_headers(sub)


def _solve(client, pid="prob-1", difficulty="easy", sub="u1"):
    return client.post("/api/v1/dsa/problems", json={
        "id": pid, "title": f"Problem {pid}", "platform": "LeetCode", "difficulty": difficulty,
        "topic": "Arrays", "status": "solved", "dateSolved": "2026-12-29", "attempts": 1,
    }, headers=H(sub))


def _summary(client, sub="u1"):
    return client.get("/api/v1/progression/summary", headers=H(sub)).json()


def test_solve_awards_once_despite_resubmission(client):
    create_player(client, "u1", "astra")
    assert _solve(client).status_code == 201
    # 10 (easy solve) + 20 (First Solve achievement)
    assert _summary(client)["globalXP"] == 30
    # Resubmitting the same record must not re-award
    r = _solve(client)
    assert r.status_code == 201
    assert _summary(client)["globalXP"] == 30


def test_revision_award_capped_at_three(client):
    create_player(client, "u1", "astra")
    _solve(client)
    for _ in range(4):
        r = client.post("/api/v1/dsa/problems/prob-1/revise", headers=H())
        assert r.status_code == 200
    # 10 solve + 20 achievement + 3*5 revisions (4th revision earns 0)
    assert _summary(client)["globalXP"] == 45


def test_delete_reverses_with_compensating_entry(client):
    create_player(client, "u1", "astra")
    _solve(client, difficulty="hard")  # 40 + 20 first-solve + 60 first-hard + 25 first-levelup = 145
    assert _summary(client)["globalXP"] == 145
    r = client.delete("/api/v1/dsa/problems/prob-1", headers=H())
    assert r.status_code == 200
    # Solve award reversed (-40); achievements stand (never silently revoked)
    assert _summary(client)["globalXP"] == 105
    ledger = client.get("/api/v1/progression/ledger", headers=H()).json()["items"]
    reversals = [tx for tx in ledger if tx["type"] == "reversal"]
    assert len(reversals) == 1 and reversals[0]["amount"] == -40


def test_invalidate_reverses(client):
    create_player(client, "u1", "astra")
    _solve(client)
    r = client.patch("/api/v1/dsa/problems/prob-1", json={
        "title": "Problem prob-1", "platform": "LeetCode", "difficulty": "easy", "topic": "Arrays",
        "status": "attempted", "attempts": 1,
    }, headers=H())
    assert r.status_code == 200
    assert _summary(client)["globalXP"] == 20  # only the achievement remains


def test_global_and_path_xp_consistency(client):
    create_player(client, "u1", "astra")
    _solve(client, difficulty="medium")  # 20 dsa + 20 achievement(dsa path) = 40
    summary = _summary(client)
    dsa_path = next(p for p in summary["paths"] if p["path"] == "dsa")
    assert dsa_path["progress"]["totalXP"] == 40
    assert summary["globalXP"] == 40
    other = next(p for p in summary["paths"] if p["path"] == "gate")
    assert other["progress"]["totalXP"] == 0


def test_disabled_path_earns_no_xp(client):
    create_player(client, "u1", "astra")
    client.patch("/api/v1/player/me/settings", json={"enabledPaths": ["academics", "dsa", "achievements"]}, headers=H())
    r = client.post("/api/v1/gate/subjects", json={"id": "gs1", "name": "OS"}, headers=H())
    assert r.status_code == 201
    r = client.post("/api/v1/gate/topics", json={"id": "gt1", "subject_id": "gs1", "name": "Scheduling", "status": "learning"}, headers=H())
    assert r.status_code == 201
    ledger = client.get("/api/v1/progression/ledger", headers=H()).json()["items"]
    assert all(tx["path"] != "gate" for tx in ledger)
    # And no GATE quests are generated while disabled
    quests = client.get("/api/v1/quests", headers=H()).json()["items"]
    assert all(q["pathId"] != "gate" for q in quests)


def test_level_up_counter_and_notification(client):
    create_player(client, "u1", "astra")
    # 11 hard solves: 11*40=440 + first-solve 20 + first-hard 60 + problems-10 40 + first-levelup 25 = 585
    for i in range(11):
        _solve(client, pid=f"prob-{i}", difficulty="hard")
    summary = _summary(client)
    assert summary["globalXP"] == 585
    assert summary["globalProgress"]["level"] == 4  # cumulative L4 = 500
    notifs = client.get("/api/v1/notifications", headers=H()).json()["items"]
    assert any(n["type"] == "level-up" for n in notifs)
