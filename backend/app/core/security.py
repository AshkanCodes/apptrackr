import uuid
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import HTTPException, Request

from app.core.config import get_settings

settings = get_settings()

JWT_ALGORITHM = "HS256"


def create_access_token(user_id: uuid.UUID) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_expire_minutes),
        "type": "access",
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=JWT_ALGORITHM)


def _unauthorized(message: str) -> HTTPException:
    return HTTPException(
        status_code=401,
        detail={"code": "unauthorized", "message": message},
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user_id(request: Request) -> uuid.UUID:
    authorization = request.headers.get("authorization")
    if not authorization or not authorization.lower().startswith("bearer "):
        raise _unauthorized("Missing bearer token")

    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, settings.jwt_secret_key, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        raise _unauthorized("Invalid or expired token") from None

    if payload.get("type") != "access":
        raise _unauthorized("Invalid token type")

    try:
        return uuid.UUID(payload.get("sub"))
    except (TypeError, ValueError):
        raise _unauthorized("Invalid token subject") from None
