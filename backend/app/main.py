"""ASCEND backend application factory.

Modular monolith: Supabase Auth verifies identity (JWT), FastAPI owns all
business rules, PostgreSQL is authoritative. The mobile app is an offline
cache + operation queue."""
from __future__ import annotations

import os
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.router import api_router, health_router
from app.core.config import Settings, get_settings
from app.core.exceptions import AppError
from app.core.logging import configure_logging, get_logger
from app.core.rate_limit import RateLimitMiddleware
from app.core.security import TokenVerifier
from app.services.storage_service import StorageService

logger = get_logger("ascend.main")


class RequestIdMiddleware:
    """Pure ASGI middleware: assigns/propagates X-Request-ID and logs timing.
    Authorization headers and bodies are never logged."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        headers = dict(scope.get("headers") or [])
        request_id = headers.get(b"x-request-id", b"").decode() or str(uuid.uuid4())
        scope["state"] = {**scope.get("state", {}), "request_id": request_id}

        async def send_wrapper(message):
            if message["type"] == "http.response.start":
                hdrs = [(k, v) for k, v in message.get("headers", []) if k.lower() != b"x-request-id"]
                hdrs.append((b"x-request-id", request_id.encode()))
                message = {**message, "headers": hdrs}
            await send(message)

        start = time.time()
        await self.app(scope, receive, send_wrapper)
        logger.info("request_id=%s method=%s path=%s duration_ms=%d",
                    request_id, scope.get("method"), scope.get("path"), int((time.time() - start) * 1000))


def _error_body(request: Request, code: str, message: str, details: dict | None = None) -> dict:
    return {
        "error": {"code": code, "message": message, "details": details or {}},
        "requestId": getattr(request.state, "request_id", None),
    }


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    settings.validate_for_startup()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        # Development convenience only: create tables for a fresh SQLite file.
        if os.environ.get("AUTO_CREATE_TABLES", "").lower() in {"1", "true", "yes"}:
            from app.core.database import engine as _engine
            from app.models import Base  # noqa: F401  (registers all models)
            Base.metadata.create_all(bind=_engine)
        # Seed centrally-managed achievement definitions (idempotent).
        try:
            from app.core.database import SessionLocal
            from app.services import achievement_service
            db = SessionLocal()
            try:
                achievement_service.seed_definitions(db)
                db.commit()
            finally:
                db.close()
        except Exception as exc:  # tables may not exist yet in fresh dev setups
            logger.warning("definition seed skipped: %s", type(exc).__name__)
        yield

    app = FastAPI(title="ASCEND API", version="1.0.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.verifier = TokenVerifier(settings)
    app.state.storage = StorageService(settings)

    app.add_middleware(RateLimitMiddleware, enabled=settings.rate_limit_enabled)
    if settings.allowed_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.allowed_origins,
            allow_credentials=True,
            allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
            allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        )
    app.add_middleware(RequestIdMiddleware)

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError):
        return JSONResponse(status_code=exc.status_code,
                            content=_error_body(request, exc.code, exc.message, exc.details))

    @app.exception_handler(RequestValidationError)
    async def validation_handler(request: Request, exc: RequestValidationError):
        details = {"errors": [{"field": ".".join(str(p) for p in e["loc"]), "message": e["msg"]} for e in exc.errors()]}
        return JSONResponse(status_code=422, content=_error_body(request, "validation_error", "Request validation failed.", details))

    @app.exception_handler(StarletteHTTPException)
    async def http_handler(request: Request, exc: StarletteHTTPException):
        code = {401: "unauthenticated", 403: "forbidden", 404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
        return JSONResponse(status_code=exc.status_code, content=_error_body(request, code, str(exc.detail)))

    @app.exception_handler(IntegrityError)
    async def integrity_error_handler(request: Request, exc: IntegrityError):
        return JSONResponse(status_code=409, content=_error_body(request, "entity-id-conflict", "This record conflicts with existing data (the ID may already be in use)."))

    @app.exception_handler(Exception)
    async def unhandled_handler(request: Request, exc: Exception):
        logger.exception("unhandled error")
        return JSONResponse(status_code=500, content=_error_body(request, "internal_error", "Internal server error."))

    app.include_router(health_router)
    app.include_router(api_router)
    app.state.auto_create_tables = os.environ.get("AUTO_CREATE_TABLES", "").lower() in {"1", "true", "yes"}
    return app


app = create_app()
