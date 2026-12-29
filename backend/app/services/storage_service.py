"""Private evidence storage via Supabase Storage (server-side only).

The service-role key never leaves the server. Clients receive short-lived
signed upload/view URLs for randomized, player-scoped object paths. When
Supabase Storage is not configured the API returns an honest 503 instead of
simulating storage."""
from __future__ import annotations

import re
import uuid

import httpx
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.exceptions import AppError, validation
from app.models.achievement import AchievementRecord, EvidenceFile
from app.models.player import PlayerProfile
from app.repositories.base import get_owned

SIGNED_URL_TTL_SECONDS = 3600


def _sanitize_filename(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", name).strip("-._") or "evidence"
    return cleaned[:120]


class StorageService:
    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.settings = settings
        self._transport = transport

    def _require_configured(self):
        if not self.settings.storage_configured:
            raise AppError(503, "storage_not_configured",
                           "Private evidence storage is not configured on this server (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required).")

    def _client(self) -> httpx.Client:
        return httpx.Client(base_url=self.settings.supabase_url, transport=self._transport, timeout=30.0)

    def _headers(self) -> dict:
        key = self.settings.supabase_service_role_key
        return {"Authorization": f"Bearer {key}", "apikey": key}

    def initiate(self, db: Session, player: PlayerProfile, achievement_id: str, filename: str, mime_type: str, size_bytes: int) -> dict:
        # Ownership first (404 hides other users' records), then configuration,
        # then payload validation — in that order, always.
        get_owned(db, AchievementRecord, player.id, achievement_id, "Achievement")
        self._require_configured()
        if mime_type not in self.settings.evidence_allowed_mime:
            raise validation(f"MIME type '{mime_type}' is not allowed. Allowed: {', '.join(self.settings.evidence_allowed_mime)}.")
        if size_bytes <= 0 or size_bytes > self.settings.evidence_max_bytes:
            raise validation(f"Evidence size must be between 1 and {self.settings.evidence_max_bytes} bytes.")
        storage_path = f"{player.id}/{achievement_id}/{uuid.uuid4()}-{_sanitize_filename(filename)}"
        bucket = self.settings.supabase_storage_bucket
        with self._client() as client:
            resp = client.post(f"/storage/v1/object/upload/sign/{bucket}/{storage_path}", headers=self._headers(), json={})
            resp.raise_for_status()
            signed = resp.json()
        upload_url = f"{self.settings.supabase_url}{signed['signedURL']}" if signed.get("signedURL", "").startswith("/") else signed.get("signedURL", "")
        row = EvidenceFile(player_id=player.id, achievement_id=achievement_id, storage_path=storage_path,
                           mime_type=mime_type, size_bytes=int(size_bytes), status="pending")
        db.add(row)
        db.flush()
        return {"evidenceId": row.id, "storagePath": storage_path, "uploadUrl": upload_url, "expiresIn": SIGNED_URL_TTL_SECONDS}

    def complete(self, db: Session, player: PlayerProfile, evidence_id: str) -> EvidenceFile:
        row = get_owned(db, EvidenceFile, player.id, evidence_id, "Evidence")
        self._require_configured()
        bucket = self.settings.supabase_storage_bucket
        with self._client() as client:
            resp = client.head(f"/storage/v1/object/{bucket}/{row.storage_path}", headers=self._headers())
        if resp.status_code != 200:
            raise validation("The uploaded object was not found yet. Finish the upload, then confirm again.")
        row.status = "uploaded"
        db.flush()
        record = get_owned(db, AchievementRecord, player.id, row.achievement_id, "Achievement")
        if record.verification_status != "verified":
            record.verification_status = "evidence-attached"
            if not record.evidence_reference:
                record.evidence_reference = row.storage_path
            if record.evidence_type == "none":
                record.evidence_type = "local-reference"
        db.flush()
        return row

    def view_url(self, db: Session, player: PlayerProfile, evidence_id: str) -> dict:
        row = get_owned(db, EvidenceFile, player.id, evidence_id, "Evidence")
        self._require_configured()
        if row.status != "uploaded":
            raise validation("Evidence has not been uploaded yet.")
        bucket = self.settings.supabase_storage_bucket
        with self._client() as client:
            resp = client.post(f"/storage/v1/object/sign/{bucket}/{row.storage_path}", headers=self._headers(),
                               json={"expiresIn": SIGNED_URL_TTL_SECONDS})
            resp.raise_for_status()
            signed = resp.json()
        url = signed.get("signedURL", "")
        if url.startswith("/"):
            url = f"{self.settings.supabase_url}{url}"
        return {"url": url, "expiresIn": SIGNED_URL_TTL_SECONDS}

    def delete_object(self, storage_path: str) -> bool:
        if not self.settings.storage_configured:
            return False
        bucket = self.settings.supabase_storage_bucket
        try:
            with self._client() as client:
                resp = client.request("DELETE", f"/storage/v1/object/{bucket}", headers=self._headers(),
                                      json={"prefixes": [storage_path]})
            return resp.status_code in (200, 204)
        except Exception:
            return False
