import uuid

from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user_id
from app.db.session import get_db
from app.models.application import Application
from app.models.user import User
from app.services.applications import get_owned_application


async def get_current_application(
    application_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> Application:
    application = await get_owned_application(db, user_id, application_id)
    if application is None:
        raise HTTPException(
            status_code=403,
            detail={"code": "application_forbidden", "message": "Application not found"},
        )
    return application


async def get_current_user(
    user_id: uuid.UUID = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail={"code": "unauthorized", "message": "User not found"},
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
