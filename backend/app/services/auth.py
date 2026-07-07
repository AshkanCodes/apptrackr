import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.refresh_token import RefreshToken
from app.models.user import User

settings = get_settings()


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode()).hexdigest()


def _generate_raw_token() -> str:
    return secrets.token_urlsafe(32)


async def upsert_user_from_google(
    db: AsyncSession,
    *,
    google_sub: str,
    email: str,
    name: str | None,
    avatar_url: str | None,
) -> User:
    result = await db.execute(select(User).where(User.google_sub == google_sub))
    user = result.scalar_one_or_none()
    if user is None:
        user = User(
            google_sub=google_sub,
            email=email,
            name=name or email,
            avatar_url=avatar_url,
        )
        db.add(user)
    else:
        user.email = email
        user.name = name or email
        user.avatar_url = avatar_url
    await db.flush()
    return user


async def create_refresh_token(db: AsyncSession, user_id: uuid.UUID) -> tuple[str, RefreshToken]:
    raw_token = _generate_raw_token()
    row = RefreshToken(
        user_id=user_id,
        token_hash=_hash_token(raw_token),
        expires_at=datetime.now(UTC) + timedelta(days=settings.refresh_token_expire_days),
    )
    db.add(row)
    await db.flush()
    return raw_token, row


async def revoke_all_for_user(db: AsyncSession, user_id: uuid.UUID) -> None:
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )


async def revoke_refresh_token(db: AsyncSession, raw_token: str) -> None:
    token_hash = _hash_token(raw_token)
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == token_hash, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    await db.commit()


async def rotate_refresh_token(db: AsyncSession, raw_token: str) -> tuple[str, uuid.UUID] | None:
    """Validate and rotate a refresh token. Returns (new_raw_token, user_id) on success.

    Uses SELECT ... FOR UPDATE on the token row so two concurrent /auth/refresh
    calls presenting the same cookie can't both succeed: the second blocks on
    the row lock until the first commits, then sees revoked_at already set and
    is rejected. This means a genuine double-fire from the same browser tab
    (e.g. two tabs racing on load) results in one succeeding and one being
    logged out, rather than silently allowing both — we accept that tradeoff
    for v1 rather than building a reuse grace window.
    """
    token_hash = _hash_token(raw_token)
    result = await db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash).with_for_update()
    )
    token_row = result.scalar_one_or_none()

    if token_row is None:
        return None

    now = datetime.now(UTC)
    if token_row.revoked_at is not None:
        # Reuse of an already-rotated-away token is a theft signal: kill every
        # active session for this user rather than trusting a grace window.
        await revoke_all_for_user(db, token_row.user_id)
        await db.commit()
        return None

    if token_row.expires_at < now:
        await db.commit()
        return None

    token_row.revoked_at = now
    new_raw_token, _ = await create_refresh_token(db, token_row.user_id)
    user_id = token_row.user_id
    await db.commit()
    return new_raw_token, user_id
