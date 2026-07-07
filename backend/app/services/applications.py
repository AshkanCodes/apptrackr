import uuid
from datetime import UTC, datetime

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.application import Application, ApplicationStatus
from app.models.application_event import ApplicationEvent, ApplicationEventType
from app.models.ghosting_prediction import GhostingPrediction
from app.schemas.application import ApplicationCreate, ApplicationUpdate


def touch_last_activity(application: Application, when: datetime | None = None) -> None:
    """The single place that ever writes Application.last_activity_at."""
    application.last_activity_at = when or datetime.now(UTC)


async def create_application(
    db: AsyncSession, user_id: uuid.UUID, data: ApplicationCreate
) -> Application:
    application = Application(user_id=user_id, **data.model_dump())
    touch_last_activity(application)
    db.add(application)
    await db.commit()
    await db.refresh(application)
    return application


async def get_owned_application(
    db: AsyncSession, user_id: uuid.UUID, application_id: uuid.UUID
) -> Application | None:
    result = await db.execute(
        select(Application).where(
            Application.id == application_id, Application.user_id == user_id
        )
    )
    return result.scalar_one_or_none()


async def list_applications(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    status: ApplicationStatus | None,
    source: str | None,
    search: str | None,
    limit: int,
    offset: int,
) -> tuple[list[Application], int]:
    filters = [Application.user_id == user_id]
    if status is not None:
        filters.append(Application.status == status)
    if source is not None:
        filters.append(Application.source == source)
    if search is not None:
        like = f"%{search}%"
        filters.append(or_(Application.company.ilike(like), Application.role_title.ilike(like)))

    count_result = await db.execute(select(func.count()).select_from(Application).where(*filters))
    total = int(count_result.scalar_one())

    result = await db.execute(
        select(Application)
        .where(*filters)
        .order_by(Application.last_activity_at.desc())
        .limit(limit)
        .offset(offset)
    )
    items = list(result.scalars().all())
    return items, total


async def update_application(
    db: AsyncSession, application: Application, data: ApplicationUpdate
) -> Application:
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(application, field, value)
    touch_last_activity(application)
    await db.commit()
    await db.refresh(application)
    return application


async def update_status(
    db: AsyncSession, application: Application, new_status: ApplicationStatus
) -> Application:
    old_status = application.status
    now = datetime.now(UTC)
    application.status = new_status
    db.add(
        ApplicationEvent(
            application_id=application.id,
            event_type=ApplicationEventType.STATUS_CHANGE,
            payload={"from": old_status.value, "to": new_status.value},
            occurred_at=now,
        )
    )
    touch_last_activity(application, now)
    await db.commit()
    await db.refresh(application)
    return application


async def delete_application(db: AsyncSession, application: Application) -> None:
    await db.delete(application)
    await db.commit()


async def get_application_detail_extras(
    db: AsyncSession, application_id: uuid.UUID
) -> tuple[int, GhostingPrediction | None]:
    count_result = await db.execute(
        select(func.count())
        .select_from(ApplicationEvent)
        .where(ApplicationEvent.application_id == application_id)
    )
    event_count = int(count_result.scalar_one())

    prediction_result = await db.execute(
        select(GhostingPrediction)
        .where(GhostingPrediction.application_id == application_id)
        .order_by(GhostingPrediction.created_at.desc())
        .limit(1)
    )
    latest_prediction = prediction_result.scalar_one_or_none()
    return event_count, latest_prediction
