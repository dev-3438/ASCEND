"""Test fixtures: isolated SQLite per test, HS256 dev tokens (real signature
verification through the same code path as production legacy-secret mode)."""
from __future__ import annotations

import time

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.core.database import get_db
from app.main import create_app
from app.models import Base
from app.services import achievement_service

TEST_SECRET = "test-secret-test-secret-0123456789abcdef"


def make_token(sub: str, *, secret: str = TEST_SECRET, exp_offset: int = 3600, aud: str = "authenticated", extra: dict | None = None) -> str:
    payload = {"sub": sub, "aud": aud, "exp": int(time.time()) + exp_offset}
    if extra:
        payload.update(extra)
    return jwt.encode(payload, secret, algorithm="HS256")


@pytest.fixture()
def db_engine(tmp_path):
    url = f"sqlite:///{tmp_path}/test.db"
    engine = create_engine(url, connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture()
def db_session(db_engine):
    factory = sessionmaker(bind=db_engine, autoflush=False, expire_on_commit=False)
    session = factory()
    achievement_service.seed_definitions(session)
    session.commit()
    yield session
    session.close()


@pytest.fixture()
def client(db_engine, db_session):
    settings = Settings(
        environment="test",
        database_url=str(db_engine.url),
        dev_jwt_secret=TEST_SECRET,
        rate_limit_enabled=False,
        allowed_origins=[],
    )
    app = create_app(settings)

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


def auth_headers(sub: str, **kw) -> dict:
    return {"Authorization": f"Bearer {make_token(sub, **kw)}"}


def create_player(client: TestClient, sub: str, username: str, timezone: str = "Asia/Kolkata") -> dict:
    r = client.post("/api/v1/player", json={"username": username, "timezone": timezone}, headers=auth_headers(sub))
    assert r.status_code == 201, r.text
    return r.json()
