"""Minimal fixed-window rate limiter middleware (in-memory; single-instance
deployments). For multi-instance production use a shared store (e.g. Redis)
in front of the same interface."""
from __future__ import annotations

import time
from collections import defaultdict

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

# (method, path-prefix) -> (max_requests, window_seconds)
LIMITS: list[tuple[str, str, int, int]] = [
    ("POST", "/api/v1/player", 10, 60),          # profile creation
    ("POST", "/api/v1/sync/push", 60, 60),
    ("POST", "/api/v1/sync/migrate", 5, 60),
    ("POST", "/api/v1/events", 120, 60),
    ("POST", "/api/v1/achievements/", 30, 60),   # evidence initiation etc.
    ("DELETE", "/api/v1/player", 3, 300),        # account deletion
]


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, enabled: bool = True):
        super().__init__(app)
        self.enabled = enabled
        self._buckets: dict[tuple[str, str, int], tuple[int, float]] = defaultdict(lambda: (0, 0.0))

    def _limit_for(self, method: str, path: str) -> tuple[int, int] | None:
        for m, prefix, limit, window in LIMITS:
            if method == m and path.startswith(prefix):
                return limit, window
        return None

    async def dispatch(self, request: Request, call_next):
        if not self.enabled:
            return await call_next(request)
        rule = self._limit_for(request.method, request.url.path)
        if rule is None:
            return await call_next(request)
        limit, window = rule
        now = time.time()
        key = (request.method, request.url.path.split("/")[2] if len(request.url.path.split("/")) > 2 else request.url.path, int(now // window))
        count, _ = self._buckets.get(key, (0, 0.0))
        # per-client IP dimension
        ip = request.client.host if request.client else "unknown"
        client_key = (ip, key[1], key[2])
        count, _ = self._buckets.get(client_key, (0, 0.0))
        if count >= limit:
            return JSONResponse(
                status_code=429,
                content={"error": {"code": "rate_limited", "message": "Too many requests. Retry later.", "details": {}}},
                headers={"Retry-After": str(window)},
            )
        self._buckets[client_key] = (count + 1, now)
        return await call_next(request)
