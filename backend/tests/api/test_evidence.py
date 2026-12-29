import httpx

from app.core.config import Settings
from app.services.storage_service import StorageService
from tests.conftest import TEST_SECRET, auth_headers, create_player


def _storage_app(client, transport):
    settings = Settings(
        environment="test", database_url="sqlite://", dev_jwt_secret=TEST_SECRET,
        supabase_url="https://proj.supabase.co", supabase_service_role_key="service-role-key",
        supabase_storage_bucket="evidence",
    )
    client.app.state.storage = StorageService(settings, transport=transport)
    return settings


def test_evidence_upload_flow_with_signed_urls(client):
    create_player(client, "user-a", "alice")
    rec = client.post("/api/v1/achievements", json={
        "title": "Cert", "category": "Certifications", "dateAchieved": "2026-12-01", "rewardKind": "certificate",
    }, headers=auth_headers("user-a")).json()

    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.setdefault("urls", []).append(str(request.url))
        seen.setdefault("auth", []).append(request.headers.get("authorization"))
        if request.method == "POST" and "/upload/sign/" in str(request.url):
            return httpx.Response(200, json={"signedURL": "/storage/v1/object/upload/sign/evidence/x?token=t"})
        if request.method == "HEAD":
            return httpx.Response(200)
        if request.method == "POST" and "/object/sign/" in str(request.url):
            return httpx.Response(200, json={"signedURL": "/storage/v1/object/sign/evidence/x?token=v"})
        return httpx.Response(404)

    _storage_app(client, httpx.MockTransport(handler))

    # Bad MIME rejected before any storage call
    r = client.post(f"/api/v1/achievements/{rec['id']}/evidence",
                    json={"filename": "evil.exe", "mimeType": "application/x-msdownload", "sizeBytes": 100},
                    headers=auth_headers("user-a"))
    assert r.status_code == 422
    # Oversized rejected
    r = client.post(f"/api/v1/achievements/{rec['id']}/evidence",
                    json={"filename": "big.pdf", "mimeType": "application/pdf", "sizeBytes": 50_000_000},
                    headers=auth_headers("user-a"))
    assert r.status_code == 422

    r = client.post(f"/api/v1/achievements/{rec['id']}/evidence",
                    json={"filename": "my cert.pdf", "mimeType": "application/pdf", "sizeBytes": 2048},
                    headers=auth_headers("user-a"))
    assert r.status_code == 200
    body = r.json()
    assert body["storagePath"].startswith(result_player_id(client, "user-a"))
    assert "/upload/sign/" in body["uploadUrl"]
    assert all(a == "Bearer service-role-key" for a in seen["auth"])  # service key used server-side only

    r = client.post(f"/api/v1/achievements/{rec['id']}/evidence/{body['evidenceId']}/complete", headers=auth_headers("user-a"))
    assert r.status_code == 200 and r.json()["status"] == "uploaded"

    # Record moved to evidence-attached (never verified by the user)
    records = client.get("/api/v1/achievements", headers=auth_headers("user-a")).json()["records"]
    assert records[0]["verificationStatus"] == "evidence-attached"

    r = client.get(f"/api/v1/achievements/{rec['id']}/evidence/{body['evidenceId']}/url", headers=auth_headers("user-a"))
    assert r.status_code == 200 and "token=v" in r.json()["url"]


def result_player_id(client, sub):
    return client.get("/api/v1/auth/me", headers=auth_headers(sub)).json()["player"]["id"]
