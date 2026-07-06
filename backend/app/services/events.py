import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.application import Application
from app.models.application_event import ApplicationEvent
from app.schemas.application_event import ApplicationEventCreate
from app.services.applications import touch_last_activity


async def create_event(
    db: AsyncSession, application: Application, data: ApplicationEventCreate
) -> ApplicationEvent:
    occurred_at = data.occurred_at or datetime.now(UTC)
    event = ApplicationEvent(
        application_id=application.id,
        event_type=data.event_type,
        payload=data.payload,
        occurred_at=occurred_at,
    )
    db.add(event)
    touch_last_activity(application, occurred_at)
    await db.commit()
    await db.refresh(event)
    return event


async def list_events(db: AsyncSession, application_id: uuid.UUID) -> list[ApplicationEvent]:
    result = await db.execute(
        select(ApplicationEvent)
        .where(ApplicationEvent.application_id == application_id)
        .order_by(ApplicationEvent.occurred_at.asc())
    )
    return list(result.scalars().all())
