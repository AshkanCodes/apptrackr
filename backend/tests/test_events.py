import uuid
from typing import Any

from httpx import AsyncClient


async def _create_application(client: AsyncClient) -> dict[str, Any]:
    response = await client.post(
        "/api/v1/applications", json={"company": "Acme", "role_title": "Engineer"}
    )
    assert response.status_code == 201
    result: dict[str, Any] = response.json()
    return result


async def test_create_and_list_events(client: AsyncClient) -> None:
    application = await _create_application(client)

    response = await client.post(
        f"/api/v1/applications/{application['id']}/events",
        json={"event_type": "email_sent", "payload": {"subject": "Following up"}},
    )
    assert response.status_code == 201
    event = response.json()
    assert event["event_type"] == "email_sent"
    assert event["payload"] == {"subject": "Following up"}

    list_response = await client.get(f"/api/v1/applications/{application['id']}/events")
    events = list_response.json()
    assert len(events) == 1

    detail_response = await client.get(f"/api/v1/applications/{application['id']}")
    assert detail_response.json()["event_count"] == 1


async def test_event_touches_last_activity(client: AsyncClient) -> None:
    application = await _create_application(client)
    original_activity = application["last_activity_at"]

    await client.post(
        f"/api/v1/applications/{application['id']}/events",
        json={"event_type": "note", "payload": None},
    )

    detail_response = await client.get(f"/api/v1/applications/{application['id']}")
    assert detail_response.json()["last_activity_at"] != original_activity


async def test_events_for_nonexistent_application(client: AsyncClient) -> None:
    response = await client.get(f"/api/v1/applications/{uuid.uuid4()}/events")
    assert response.status_code == 403
