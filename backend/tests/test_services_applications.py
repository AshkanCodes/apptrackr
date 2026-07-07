import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.application import Application, ApplicationStatus
from app.models.application_event import ApplicationEventType
from app.models.user import User
from app.schemas.application import ApplicationCreate, ApplicationUpdate
from app.schemas.application_event import ApplicationEventCreate
from app.services import applications as applications_service
from app.services import events as events_service


async def test_create_application_sets_last_activity(
    db_session: AsyncSession, test_user: User
) -> None:
    application = await applications_service.create_application(
        db_session, test_user.id, ApplicationCreate(company="Acme", role_title="Engineer")
    )
    assert application.last_activity_at is not None
    assert application.status == ApplicationStatus.APPLIED


def test_touch_last_activity_sets_given_time() -> None:
    application = Application(
        user_id=uuid.uuid4(),
        company="Acme",
        role_title="Engineer",
        last_activity_at=datetime.now(UTC) - timedelta(days=1),
    )
    when = datetime.now(UTC)
    applications_service.touch_last_activity(application, when)
    assert application.last_activity_at == when


async def test_get_owned_application_returns_none_for_wrong_user(
    db_session: AsyncSession, test_user: User
) -> None:
    application = await applications_service.create_application(
        db_session, test_user.id, ApplicationCreate(company="Acme", role_title="Engineer")
    )
    result = await applications_service.get_owned_application(
        db_session, uuid.uuid4(), application.id
    )
    assert result is None


async def test_update_status_creates_event_and_touches_activity(
    db_session: AsyncSession, test_user: User
) -> None:
    application = await applications_service.create_application(
        db_session, test_user.id, ApplicationCreate(company="Acme", role_title="Engineer")
    )
    before = application.last_activity_at

    updated = await applications_service.update_status(
        db_session, application, ApplicationStatus.INTERVIEW
    )
    assert updated.status == ApplicationStatus.INTERVIEW
    assert updated.last_activity_at > before

    event_count, latest_prediction = await applications_service.get_application_detail_extras(
        db_session, application.id
    )
    assert event_count == 1
    assert latest_prediction is None


async def test_update_application_partial_update(
    db_session: AsyncSession, test_user: User
) -> None:
    application = await applications_service.create_application(
        db_session, test_user.id, ApplicationCreate(company="Acme", role_title="Engineer")
    )
    updated = await applications_service.update_application(
        db_session, application, ApplicationUpdate(notes="Called recruiter")
    )
    assert updated.notes == "Called recruiter"
    assert updated.company == "Acme"


async def test_update_application_touches_last_activity(
    db_session: AsyncSession, test_user: User
) -> None:
    application = await applications_service.create_application(
        db_session, test_user.id, ApplicationCreate(company="Acme", role_title="Engineer")
    )
    before = application.last_activity_at

    updated = await applications_service.update_application(
        db_session, application, ApplicationUpdate(notes="Called recruiter")
    )
    assert updated.last_activity_at > before


async def test_delete_application(db_session: AsyncSession, test_user: User) -> None:
    application = await applications_service.create_application(
        db_session, test_user.id, ApplicationCreate(company="Acme", role_title="Engineer")
    )
    await applications_service.delete_application(db_session, application)
    result = await applications_service.get_owned_application(
        db_session, test_user.id, application.id
    )
    assert result is None


async def test_events_service_touches_last_activity(
    db_session: AsyncSession, test_user: User
) -> None:
    application = await applications_service.create_application(
        db_session, test_user.id, ApplicationCreate(company="Acme", role_title="Engineer")
    )
    before = application.last_activity_at

    await events_service.create_event(
        db_session,
        application,
        ApplicationEventCreate(event_type=ApplicationEventType.NOTE, payload={"text": "x"}),
    )
    assert application.last_activity_at > before

    events = await events_service.list_events(db_session, application.id)
    assert len(events) == 1
