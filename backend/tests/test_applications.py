import uuid
from datetime import UTC, datetime
from typing import Any

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import TEST_USER_ID
from app.models.application import Application, ApplicationStatus
from app.models.user import User


async def _create_application(client: AsyncClient, **overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {"company": "Acme", "role_title": "Engineer", "source": "referral"}
    payload.update(overrides)
    response = await client.post("/api/v1/applications", json=payload)
    assert response.status_code == 201
    result: dict[str, Any] = response.json()
    return result


async def test_create_application(client: AsyncClient) -> None:
    data = await _create_application(client)
    assert data["company"] == "Acme"
    assert data["status"] == "applied"
    assert data["user_id"] == str(TEST_USER_ID)
    assert data["last_activity_at"] is not None


async def test_get_application_detail(client: AsyncClient) -> None:
    created = await _create_application(client)
    response = await client.get(f"/api/v1/applications/{created['id']}")
    assert response.status_code == 200
    body = response.json()
    assert body["event_count"] == 0
    assert body["latest_prediction"] is None


async def test_get_application_forbidden_when_not_owned(client: AsyncClient) -> None:
    response = await client.get(f"/api/v1/applications/{uuid.uuid4()}")
    assert response.status_code == 403
    assert response.json()["error"]["code"] == "application_forbidden"


async def test_list_applications_pagination_and_filters(client: AsyncClient) -> None:
    await _create_application(client, company="Acme", source="referral")
    await _create_application(client, company="Globex", source="board")

    response = await client.get("/api/v1/applications", params={"limit": 1, "offset": 0})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert len(body["items"]) == 1

    response = await client.get("/api/v1/applications", params={"source": "board"})
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["company"] == "Globex"

    response = await client.get("/api/v1/applications", params={"search": "acme"})
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["company"] == "Acme"


async def test_list_applications_status_filter(client: AsyncClient) -> None:
    acme = await _create_application(client, company="Acme")
    await _create_application(client, company="Globex")

    await client.patch(f"/api/v1/applications/{acme['id']}/status", json={"status": "interview"})

    response = await client.get("/api/v1/applications", params={"status": "interview"})
    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["company"] == "Acme"

    response = await client.get("/api/v1/applications", params={"status": "applied"})
    body = response.json()
    assert body["total"] == 1
    assert body["items"][0]["company"] == "Globex"


async def test_update_application_fields(client: AsyncClient) -> None:
    created = await _create_application(client)
    response = await client.patch(
        f"/api/v1/applications/{created['id']}", json={"notes": "Great chat with recruiter"}
    )
    assert response.status_code == 200
    assert response.json()["notes"] == "Great chat with recruiter"


async def test_update_application_bumps_last_activity(client: AsyncClient) -> None:
    created = await _create_application(client)
    original_activity = created["last_activity_at"]

    response = await client.patch(
        f"/api/v1/applications/{created['id']}", json={"notes": "Called recruiter"}
    )
    assert response.status_code == 200
    assert response.json()["last_activity_at"] != original_activity


async def test_update_application_ignores_status_field(client: AsyncClient) -> None:
    created = await _create_application(client)
    response = await client.patch(f"/api/v1/applications/{created['id']}", json={"status": "offer"})
    assert response.status_code == 200
    assert response.json()["status"] == "applied"


async def test_status_change_logs_event_and_bumps_last_activity(client: AsyncClient) -> None:
    created = await _create_application(client)
    original_activity = created["last_activity_at"]

    response = await client.patch(
        f"/api/v1/applications/{created['id']}/status", json={"status": "screening"}
    )
    assert response.status_code == 200
    updated = response.json()
    assert updated["status"] == "screening"
    assert updated["last_activity_at"] != original_activity

    events_response = await client.get(f"/api/v1/applications/{created['id']}/events")
    events = events_response.json()
    assert len(events) == 1
    assert events[0]["event_type"] == "status_change"
    assert events[0]["payload"] == {"from": "applied", "to": "screening"}


async def test_delete_application(client: AsyncClient) -> None:
    created = await _create_application(client)
    response = await client.delete(f"/api/v1/applications/{created['id']}")
    assert response.status_code == 204

    response = await client.get(f"/api/v1/applications/{created['id']}")
    assert response.status_code == 403


async def test_ownership_scoping(client: AsyncClient, db_session: AsyncSession) -> None:
    other_user = User(email="other@example.com", name="Other User")
    db_session.add(other_user)
    await db_session.flush()

    other_app = Application(
        user_id=other_user.id,
        company="Initech",
        role_title="Analyst",
        status=ApplicationStatus.APPLIED,
        last_activity_at=datetime.now(UTC),
    )
    db_session.add(other_app)
    await db_session.flush()

    response = await client.get(f"/api/v1/applications/{other_app.id}")
    assert response.status_code == 403

    list_response = await client.get("/api/v1/applications")
    ids = [item["id"] for item in list_response.json()["items"]]
    assert str(other_app.id) not in ids
