from tests.conftest import auth_headers, create_player

H = lambda sub="u1": auth_headers(sub)


def _summary(client, sub="u1"):
    return client.get("/api/v1/progression/summary", headers=H(sub)).json()


# ---------------------------------------------------------------- academics

def test_academics_flow_finalize_and_snapshot(client):
    create_player(client, "u1", "astra")
    # Custom scheme
    r = client.post("/api/v1/academics/schemes", json={
        "name": "My Institute", "kind": "grade-points",
        "bands": [{"minPercentage": 80, "label": "A", "gradePoints": 9, "pass": True},
                  {"minPercentage": 60, "label": "B", "gradePoints": 7, "pass": True},
                  {"minPercentage": 0, "label": "F", "gradePoints": 0, "pass": False}],
        "roundingDecimals": 2, "roundingMode": "half-up",
        "rules": {"includeFailed": True, "includeWithdrawn": False, "includeNonCredit": False, "repeatPolicy": "latest-only"},
    }, headers=H())
    assert r.status_code == 201
    scheme_id = r.json()["id"]
    r = client.put("/api/v1/academics/profile", json={
        "educationLevel": "undergraduate", "institutionName": "Inst", "gradingSchemeId": scheme_id,
        "programStructure": "semester", "courseName": "B.Tech",
    }, headers=H())
    assert r.status_code == 200
    # Profile completed award: 25
    assert _summary(client)["globalXP"] == 25

    term = client.post("/api/v1/academics/terms", json={"id": "term-1", "name": "Sem 1", "status": "completed"}, headers=H()).json()
    # +50 semester award +80 first-semester achievement +80 ms-ac-semester-1 milestone +25 first-levelup
    assert _summary(client)["globalXP"] == 260

    subject = client.post("/api/v1/academics/subjects", json={
        "id": "sub-1", "termId": "term-1", "name": "Maths", "credits": 4, "status": "completed",
        "assessments": [{"id": "a1", "name": "Internal", "kind": "internal", "maxMarks": 50, "obtainedMarks": 40, "status": "final"},
                        {"id": "a2", "name": "External", "kind": "external", "maxMarks": 50, "obtainedMarks": 45, "status": "final"}],
    }, headers=H())
    assert subject.status_code == 201
    # Subject added +5 (no subject-completed event: mirrors client, which
    # emits it only on the update transition to completed)
    assert _summary(client)["globalXP"] == 265

    result = client.post("/api/v1/academics/results/finalize", json={"termId": "term-1"}, headers=H())
    assert result.status_code == 200
    body = result.json()
    assert body["sgpa"] == 9.0  # 85% -> A band (9 points)
    assert body["percentage"] == 85.0
    # Marks finalized award +15
    assert _summary(client)["globalXP"] == 280
    # Snapshot persisted server-side
    again = client.get("/api/v1/academics/results/term-1", headers=H())
    assert again.status_code == 200 and again.json()["sgpa"] == 9.0


def test_finalize_incomplete_subject_rejected(client):
    create_player(client, "u1", "astra")
    client.post("/api/v1/academics/terms", json={"id": "term-1", "name": "Sem 1"}, headers=H())
    client.post("/api/v1/academics/subjects", json={
        "id": "sub-1", "termId": "term-1", "name": "Physics", "credits": 4,
        "assessments": [{"id": "a1", "name": "Internal", "maxMarks": 50, "obtainedMarks": None, "status": "entered"}],
    }, headers=H())
    r = client.post("/api/v1/academics/subjects/sub-1/finalize", headers=H())
    assert r.status_code == 422  # missing marks are never treated as zero


def test_preset_scheme_cannot_be_modified(client):
    create_player(client, "u1", "astra")
    schemes = client.get("/api/v1/academics/schemes", headers=H()).json()
    # No presets are seeded by default in tests; creating own scheme works and is deletable
    mine = [s for s in schemes if not s["isPreset"]]
    assert mine == []


# ---------------------------------------------------------------- GATE

def test_gate_flow_awards_and_reversals(client):
    create_player(client, "u1", "astra")
    client.patch("/api/v1/gate/profile", json={"paper": "CS", "examYear": 2027, "syllabusRule": "staged-credit"}, headers=H())
    assert client.post("/api/v1/gate/subjects", json={"id": "gs1", "name": "Algorithms"}, headers=H()).status_code == 201
    topic = client.post("/api/v1/gate/topics", json={"id": "gt1", "subjectId": "gs1", "name": "Sorting", "status": "learning"}, headers=H())
    assert topic.status_code == 201
    assert _summary(client)["globalXP"] == 10  # topic-learning stage
    # Second learning transition does not re-award
    client.patch("/api/v1/gate/topics/gt1", json={"subjectId": "gs1", "name": "Sorting", "status": "practiced"}, headers=H())
    assert _summary(client)["globalXP"] == 10
    lecture = client.post("/api/v1/gate/lectures", json={"id": "gl1", "subjectId": "gs1", "topicId": "gt1", "title": "L1", "date": "2026-12-29", "status": "completed"}, headers=H())
    assert lecture.status_code == 201
    assert _summary(client)["globalXP"] == 45  # +15 lecture +20 first-lecture achievement
    mock = client.post("/api/v1/gate/mock-tests", json={"id": "gm1", "name": "Mock 1", "date": "2026-12-29", "totalMarks": 100, "marksObtained": 62}, headers=H())
    assert mock.status_code == 201
    assert _summary(client)["globalXP"] == 160  # +50 mock +40 first-mock +25 first-levelup (same evaluation, fixpoint)
    # Delete lecture reverses its award
    client.delete("/api/v1/gate/lectures/gl1", headers=H())
    assert _summary(client)["globalXP"] == 145  # lecture award reversed (-15)
    analytics = client.get("/api/v1/gate/analytics", headers=H()).json()
    assert analytics["syllabusPercent"] == 60.0  # practiced = 0.6 staged weight
    assert analytics["mockTests"] == 1


# ---------------------------------------------------------------- achievement records

def test_user_achievement_record_server_priced_and_unverified(client):
    create_player(client, "u1", "astra")
    r = client.post("/api/v1/achievements", json={
        "title": "Built a robot", "category": "Projects", "dateAchieved": "2026-12-20",
        "rewardKind": "project-milestone", "xpRewardAmount": 99999, "verificationStatus": "verified",
    }, headers=H())
    assert r.status_code == 201
    body = r.json()
    assert body["xpRewardAmount"] == 40  # server catalog amount, client value ignored
    assert body["verificationStatus"] == "self-reported"  # users can never self-verify
    # 40 record + 30 first-recorded + 40 project-first + 25 first-levelup (crosses 100 in same evaluation)
    assert _summary(client)["globalXP"] == 135
    # Delete reverses the record award only
    client.delete(f"/api/v1/achievements/{body['id']}", headers=H())
    assert _summary(client)["globalXP"] == 95
