import asyncio
import urllib.parse
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any
from unittest.mock import AsyncMock

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from app.core.oauth import oauth
from app.core.security import create_access_token
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.services import auth as auth_service

CSRF_HEADERS = {"X-Requested-With": "XMLHttpRequest"}


def _mock_google_token(monkeypatch: pytest.MonkeyPatch, **overrides: Any) -> None:
    userinfo = {
        "sub": "google-sub-1",
        "email": "alice@example.com",
        "name": "Alice",
        "picture": "https://example.com/pic.png",
    }
    userinfo.update(overrides)
    token = {"access_token": "fake-google-access-token", "userinfo": userinfo}
    monkeypatch.setattr(oauth.google, "authorize_access_token", AsyncMock(return_value=token))


async def _login_via_mocked_callback(
    anon_client: AsyncClient, monkeypatch: pytest.MonkeyPatch, **overrides: Any
) -> Any:
    _mock_google_token(monkeypatch, **overrides)
    response = await anon_client.get(
        "/api/v1/auth/google/callback", params={"code": "fake-code", "state": "fake-state"}
    )
    assert response.status_code == 302
    return response


async def test_google_login_redirect_has_pkce(anon_client: AsyncClient) -> None:
    response = await anon_client.get("/api/v1/auth/google/login", follow_redirects=False)
    assert response.status_code in (302, 303, 307)

    location = response.headers["location"]
    parsed = urllib.parse.urlparse(location)
    assert parsed.netloc == "accounts.google.com"

    query = urllib.parse.parse_qs(parsed.query)
    assert query["code_challenge_method"] == ["S256"]
    assert "code_challenge" in query


async def test_google_login_rate_limited(anon_client: AsyncClient) -> None:
    for _ in range(5):
        response = await anon_client.get("/api/v1/auth/google/login", follow_redirects=False)
        assert response.status_code in (302, 303, 307)

    limited = await anon_client.get("/api/v1/auth/google/login", follow_redirects=False)
    assert limited.status_code == 429
    assert limited.json()["error"]["code"] == "rate_limited"


async def test_callback_without_prior_login_is_rejected(anon_client: AsyncClient) -> None:
    """Unmocked: proves Authlib's own state check is actually wired up, not
    silently bypassed — no session exists, so this must fail before ever
    reaching the network."""
    response = await anon_client.get(
        "/api/v1/auth/google/callback", params={"code": "fake-code", "state": "fake-state"}
    )
    assert 400 <= response.status_code < 500


async def test_callback_upserts_user_and_sets_cookie(
    anon_client: AsyncClient, monkeypatch: pytest.MonkeyPatch, db_session: AsyncSession
) -> None:
    response = await _login_via_mocked_callback(anon_client, monkeypatch)

    assert response.headers["location"] == "http://localhost:5173"
    set_cookie = response.headers.get("set-cookie", "")
    assert "refresh_token=" in set_cookie
    assert "httponly" in set_cookie.lower()
    assert "samesite=strict" in set_cookie.lower()
    assert "path=/api/v1/auth" in set_cookie.lower()

    result = await db_session.execute(select(User).where(User.google_sub == "google-sub-1"))
    user = result.scalar_one()
    assert user.email == "alice@example.com"
    assert user.name == "Alice"


async def test_callback_upsert_does_not_duplicate_user(
    anon_client: AsyncClient, monkeypatch: pytest.MonkeyPatch, db_session: AsyncSession
) -> None:
    await _login_via_mocked_callback(anon_client, monkeypatch, name="Alice")
    await _login_via_mocked_callback(anon_client, monkeypatch, name="Alice Updated")

    result = await db_session.execute(select(User).where(User.google_sub == "google-sub-1"))
    users = result.scalars().all()
    assert len(users) == 1
    assert users[0].name == "Alice Updated"


async def test_refresh_rotates_token(
    anon_client: AsyncClient, monkeypatch: pytest.MonkeyPatch, db_session: AsyncSession
) -> None:
    await _login_via_mocked_callback(anon_client, monkeypatch)
    old_cookie = anon_client.cookies.get("refresh_token")
    assert old_cookie is not None

    response = await anon_client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
    assert response.status_code == 200
    body = response.json()
    assert "access_token" in body
    assert body["token_type"] == "bearer"

    new_cookie = anon_client.cookies.get("refresh_token")
    assert new_cookie is not None
    assert new_cookie != old_cookie

    user_result = await db_session.execute(select(User).where(User.google_sub == "google-sub-1"))
    user = user_result.scalar_one()
    token_result = await db_session.execute(
        select(RefreshToken).where(RefreshToken.user_id == user.id)
    )
    rows = token_result.scalars().all()
    assert len(rows) == 2
    assert sum(1 for r in rows if r.revoked_at is not None) == 1
    assert sum(1 for r in rows if r.revoked_at is None) == 1


async def test_refresh_without_csrf_header_rejected(
    anon_client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    await _login_via_mocked_callback(anon_client, monkeypatch)
    response = await anon_client.post("/api/v1/auth/refresh")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_check_failed"


async def test_refresh_with_garbage_cookie_rejected(anon_client: AsyncClient) -> None:
    anon_client.cookies.set("refresh_token", "not-a-real-token", path="/api/v1/auth")
    response = await anon_client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
    assert response.status_code == 401


async def test_rotate_expired_token_rejected(
    db_session: AsyncSession, test_user: User
) -> None:
    raw_token, row = await auth_service.create_refresh_token(db_session, test_user.id)
    row.expires_at = datetime.now(UTC) - timedelta(days=1)
    await db_session.flush()

    result = await auth_service.rotate_refresh_token(db_session, raw_token)
    assert result is None


async def test_refresh_reuse_revokes_all_sessions(
    anon_client: AsyncClient, monkeypatch: pytest.MonkeyPatch, db_session: AsyncSession
) -> None:
    await _login_via_mocked_callback(anon_client, monkeypatch)
    old_cookie = anon_client.cookies.get("refresh_token")
    assert old_cookie is not None

    first = await anon_client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
    assert first.status_code == 200

    # Reuse the now-rotated-away token — a theft signal.
    anon_client.cookies.set("refresh_token", old_cookie, path="/api/v1/auth")
    second = await anon_client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
    assert second.status_code == 401

    user_result = await db_session.execute(select(User).where(User.google_sub == "google-sub-1"))
    user = user_result.scalar_one()
    token_result = await db_session.execute(
        select(RefreshToken).where(RefreshToken.user_id == user.id)
    )
    rows = token_result.scalars().all()
    # Including the token minted by the first (legitimate) refresh above.
    assert all(r.revoked_at is not None for r in rows)


async def test_refresh_rotation_race_exactly_one_wins(engine: AsyncEngine) -> None:
    """Two concurrent /auth/refresh-style rotations of the same token: the
    SELECT ... FOR UPDATE in rotate_refresh_token must serialize them so only
    one succeeds. Bypasses the usual per-test-rollback session on purpose —
    needs two independent DB connections to create genuine lock contention."""
    session_factory = async_sessionmaker(engine, expire_on_commit=False)

    async with session_factory() as setup_session:
        user = User(email="racer@example.com", name="Racer", google_sub="race-sub")
        setup_session.add(user)
        await setup_session.flush()
        raw_token, _ = await auth_service.create_refresh_token(setup_session, user.id)
        await setup_session.commit()
        user_id = user.id

    async def attempt() -> tuple[str, uuid.UUID] | None:
        async with session_factory() as session:
            return await auth_service.rotate_refresh_token(session, raw_token)

    try:
        results = await asyncio.gather(attempt(), attempt())
        successes = [r for r in results if r is not None]
        assert len(successes) == 1
    finally:
        async with session_factory() as cleanup_session:
            user_to_delete = await cleanup_session.get(User, user_id)
            if user_to_delete is not None:
                await cleanup_session.delete(user_to_delete)
                await cleanup_session.commit()


async def test_logout_revokes_and_clears_cookie(
    anon_client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    await _login_via_mocked_callback(anon_client, monkeypatch)

    response = await anon_client.post("/api/v1/auth/logout", headers=CSRF_HEADERS)
    assert response.status_code == 204

    refresh_response = await anon_client.post("/api/v1/auth/refresh", headers=CSRF_HEADERS)
    assert refresh_response.status_code == 401


async def test_logout_without_csrf_header_rejected(anon_client: AsyncClient) -> None:
    response = await anon_client.post("/api/v1/auth/logout")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "csrf_check_failed"


async def test_me_requires_bearer_token(anon_client: AsyncClient) -> None:
    response = await anon_client.get("/api/v1/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "unauthorized"


async def test_me_returns_current_user(client: AsyncClient, test_user: User) -> None:
    response = await client.get("/api/v1/auth/me")
    assert response.status_code == 200
    body = response.json()
    assert body["id"] == str(test_user.id)
    assert body["email"] == test_user.email


async def test_cross_user_forbidden_with_real_tokens(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    create_response = await client.post(
        "/api/v1/applications", json={"company": "Acme", "role_title": "Engineer"}
    )
    assert create_response.status_code == 201
    application_id = create_response.json()["id"]

    other_user = User(email="other@example.com", name="Other", google_sub="google-sub-other")
    db_session.add(other_user)
    await db_session.flush()
    other_token = create_access_token(other_user.id)

    response = await client.get(
        f"/api/v1/applications/{application_id}",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "application_forbidden"
