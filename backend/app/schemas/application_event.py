import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.models.application_event import ApplicationEventType


class ApplicationEventCreate(BaseModel):
    event_type: ApplicationEventType
    payload: dict[str, Any] | None = None
    occurred_at: datetime | None = None


class ApplicationEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    application_id: uuid.UUID
    event_type: ApplicationEventType
    payload: dict[str, Any] | None
    occurred_at: datetime
    created_at: datetime
