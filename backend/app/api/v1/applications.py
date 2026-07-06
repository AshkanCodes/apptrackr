import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_application
from app.core.security import get_current_user_id
from app.db.session import get_db
from app.models.application import Application, ApplicationStatus
from app.schemas.application import (
    ApplicationCreate,
    ApplicationDetail,
    ApplicationRead,
    ApplicationStatusUpdate,
    ApplicationUpdate,
)
from app.schemas.ghosting_prediction import GhostingPredictionRead
from app.schemas.pagination import Page
from app.services import applications as applications_service

router = APIRouter(prefix="/applications", tags=["applications"])


@router.get("", response_model=Page[ApplicationRead])
async def list_applications(
    status: ApplicationStatus | None = None,
    source: str | None = None,
    search: str | None = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> Page[ApplicationRead]:
    items, total = await applications_service.list_applications(
        db, user_id, status=status, source=source, search=search, limit=limit, offset=offset
    )
    return Page[ApplicationRead](
        items=[ApplicationRead.model_validate(item) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post("", response_model=ApplicationRead, status_code=201)
async def create_application(
    data: ApplicationCreate,
    db: AsyncSession = Depends(get_db),
    user_id: uuid.UUID = Depends(get_current_user_id),
) -> Application:
    return await applications_service.create_application(db, user_id, data)


@router.get("/{application_id}", response_model=ApplicationDetail)
async def get_application(
    application: Application = Depends(get_current_application),
    db: AsyncSession = Depends(get_db),
) -> ApplicationDetail:
    event_count, latest_prediction = await applications_service.get_application_detail_extras(
        db, application.id
    )
    base = ApplicationRead.model_validate(application)
    prediction = (
        GhostingPredictionRead.model_validate(latest_prediction) if latest_prediction else None
    )
    return ApplicationDetail(
        **base.model_dump(), event_count=event_count, latest_prediction=prediction
    )


@router.patch("/{application_id}", response_model=ApplicationRead)
async def update_application(
    data: ApplicationUpdate,
    application: Application = Depends(get_current_application),
    db: AsyncSession = Depends(get_db),
) -> Application:
    return await applications_service.update_application(db, application, data)


@router.patch("/{application_id}/status", response_model=ApplicationRead)
async def update_application_status(
    data: ApplicationStatusUpdate,
    application: Application = Depends(get_current_application),
    db: AsyncSession = Depends(get_db),
) -> Application:
    return await applications_service.update_status(db, application, data.status)


@router.delete("/{application_id}", status_code=204)
async def delete_application(
    application: Application = Depends(get_current_application),
    db: AsyncSession = Depends(get_db),
) -> None:
    await applications_service.delete_application(db, application)
