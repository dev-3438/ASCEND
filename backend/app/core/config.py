"""Environment-driven settings. No secrets are ever hardcoded; production
refuses to start without a real Supabase verification configuration."""
from __future__ import annotations

import os
from pathlib import Path
from dataclasses import dataclass, field
from dotenv import load_dotenv

# Load the backend .env file
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(ENV_FILE, override=False)


def _bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, "").strip().lower() in {"1", "true", "yes", "on"} if os.environ.get(name) else default


@dataclass
class Settings:
    environment: str = field(default_factory=lambda: os.environ.get("ENVIRONMENT", "development"))
    log_level: str = field(default_factory=lambda: os.environ.get("LOG_LEVEL", "INFO"))
    database_url: str = field(default_factory=lambda: os.environ.get("DATABASE_URL", "sqlite:///./ascend_dev.db"))
    supabase_url: str = field(default_factory=lambda: os.environ.get("SUPABASE_URL", "").rstrip("/"))
    supabase_jwks_url: str = field(default_factory=lambda: os.environ.get("SUPABASE_JWKS_URL", ""))
    supabase_jwt_secret: str = field(default_factory=lambda: os.environ.get("SUPABASE_JWT_SECRET", ""))
    supabase_service_role_key: str = field(default_factory=lambda: os.environ.get("SUPABASE_SERVICE_ROLE_KEY", ""))
    supabase_storage_bucket: str = field(default_factory=lambda: os.environ.get("SUPABASE_STORAGE_BUCKET", "evidence"))
    dev_jwt_secret: str = field(default_factory=lambda: os.environ.get("DEV_JWT_SECRET", ""))
    jwt_audience: str = field(default_factory=lambda: os.environ.get("SUPABASE_JWT_AUDIENCE", "authenticated"))
    allowed_origins: list[str] = field(default_factory=lambda: [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()])
    rate_limit_enabled: bool = field(default_factory=lambda: _bool("RATE_LIMIT_ENABLED", True))
    evidence_max_bytes: int = 10 * 1024 * 1024
    evidence_allowed_mime: tuple[str, ...] = (
        "image/png", "image/jpeg", "image/webp", "application/pdf",
    )

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def jwks_url(self) -> str:
        if self.supabase_jwks_url:
            return self.supabase_jwks_url
        if self.supabase_url:
            return f"{self.supabase_url}/auth/v1/.well-known/jwks.json"
        return ""

    @property
    def issuer(self) -> str:
        return f"{self.supabase_url}/auth/v1" if self.supabase_url else ""

    @property
    def storage_configured(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_role_key)

    def auth_mode(self) -> str:
        """'hs256' (Supabase legacy secret) | 'jwks' (RS256) | 'dev' (local only) | 'unconfigured'."""
        if self.supabase_url:
            return "jwks"
        if self.supabase_jwt_secret:
            return "hs256"
        if self.dev_jwt_secret and not self.is_production:
            return "dev"
        return "unconfigured"

    def validate_for_startup(self) -> None:
        if self.is_production and self.auth_mode() in {"dev", "unconfigured"}:
            raise RuntimeError(
                "Production requires SUPABASE_URL (JWKS verification) or SUPABASE_JWT_SECRET. "
                "DEV_JWT_SECRET is never accepted in production."
            )
        if self.is_production and not self.database_url.startswith("postgresql"):
            raise RuntimeError("Production DATABASE_URL must be PostgreSQL.")


def get_settings() -> Settings:
    return Settings()
