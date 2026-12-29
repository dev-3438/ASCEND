from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.database import get_db

router = APIRouter()


@router.get("/health")
def health():
    return {"status": "ok"}


@router.get("/health/ready")
def ready(request: Request, db: Session = Depends(get_db)):
    checks = {"database": "unknown", "auth": "unknown"}
    try:
        db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception:
        checks["database"] = "error"
    settings = request.app.state.settings
    checks["auth"] = "ok" if settings.auth_mode() != "unconfigured" else "unconfigured"
    ready_ok = checks["database"] == "ok"
    return {"status": "ready" if ready_ok else "not-ready", "checks": checks}
