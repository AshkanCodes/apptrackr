from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_application
from app.db.session import get_db
from app.models.application import Application
from app.schemas.application_event import ApplicationEventCreate, ApplicationEventRead
from app.services import events as events_service

router = APIRouter(prefix="/applications/{application_id}/events", tags=["events"])


@router.get("", response_model=list[ApplicationEventRead])
async def list_events(
    application: Application = Depends(get_current_application),
    db: AsyncSession = Depends(get_db),
) -> list[ApplicationEventRead]:
    events = await events_service.list_events(db, application.id)
    return [ApplicationEventRead.model_validate(e) for e in events]


@router.post("", response_model=ApplicationEventRead, status_code=201)
async def create_event(
    data: ApplicationEventCreate,
    application: Application = Depends(get_current_application),
    db: AsyncSession = Depends(get_db),
) -> ApplicationEventRead:
    event = await events_service.create_event(db, application, data)
    return ApplicationEventRead.model_validate(event)
