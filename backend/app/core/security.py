"""JWT verification for Supabase-issued access tokens.

Modes (selected by configuration, never by client input):
- HS256 with SUPABASE_JWT_SECRET (Supabase legacy projects).
- RS256 via the project's JWKS endpoint (current Supabase projects).
- DEV HS256 with DEV_JWT_SECRET — non-production local dev/tests only.

Signature, issuer (when configured), audience and expiry are always validated.
Identity comes solely from the verified `sub` claim.
"""
from __future__ import annotations

import time
from functools import lru_cache

import httpx
import jwt
from jwt import PyJWKClient

from app.core.config import Settings
from app.core.exceptions import AppError, unauthenticated


class TokenVerifier:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._jwks_client: PyJWKClient | None = None
        self._jwks_fetched_at = 0.0

    def _decode(self, token: str) -> dict:
        mode = self.settings.auth_mode()
        if mode == "unconfigured":
            raise AppError(503, "auth_not_configured", "Authentication is not configured on this server.")
        options = {"require": ["exp", "sub"]}
        decode_kwargs: dict = {"options": options}
        if self.settings.jwt_audience:
            decode_kwargs["audience"] = self.settings.jwt_audience
        issuer = self.settings.issuer
        if issuer:
            decode_kwargs["issuer"] = issuer

        if mode in {"hs256", "dev"}:
            secret = self.settings.supabase_jwt_secret or self.settings.dev_jwt_secret
            return jwt.decode(token, secret, algorithms=["HS256"], **decode_kwargs)

        # JWKS / RS256
        try:
            if self._jwks_client is None or time.time() - self._jwks_fetched_at > 600:
                self._jwks_client = PyJWKClient(self.settings.jwks_url, cache_jwk_set=True)
                self._jwks_fetched_at = time.time()
            signing_key = self._jwks_client.get_signing_key_from_jwt(token)
            algorithm = signing_key.algorithm_name
            if algorithm not in {"RS256", "ES256"}:
                raise unauthenticated("Unsupported signing algorithm.")
            return jwt.decode(
                token,
                signing_key.key,
                algorithms=[algorithm],
                **decode_kwargs,
            )
        except AppError:
            raise
        except Exception as exc:  # key fetch/signature errors -> unauthenticated
            raise unauthenticated(f"Invalid token: {type(exc).__name__}") from exc

    def verify(self, authorization_header: str | None) -> dict:
        if not authorization_header or not authorization_header.startswith("Bearer "):
            raise unauthenticated("Missing Bearer token.")
        token = authorization_header[len("Bearer "):].strip()
        if not token:
            raise unauthenticated("Missing Bearer token.")
        try:
            claims = self._decode(token)
        except jwt.ExpiredSignatureError as exc:
            raise AppError(401, "token_expired", "Access token has expired. Refresh and retry.") from exc
        except jwt.InvalidTokenError as exc:
            raise unauthenticated("Invalid access token.") from exc
        sub = claims.get("sub")
        if not sub or not isinstance(sub, str):
            raise unauthenticated("Token has no subject.")
        return claims


@lru_cache(maxsize=4)
def _verifier_for(settings_id: int, settings: Settings) -> TokenVerifier:
    return TokenVerifier(settings)


def get_verifier(settings: Settings) -> TokenVerifier:
    return TokenVerifier(settings)
