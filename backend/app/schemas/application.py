import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.application import ApplicationStatus
from app.schemas.ghosting_prediction import GhostingPredictionRead


class ApplicationBase(BaseModel):
    company: str
    role_title: str
    job_url: str | None = None
    location: str | None = None
    source: str | None = None
    salary_range: str | None = None
    notes: str | None = None


class ApplicationCreate(ApplicationBase):
    status: ApplicationStatus = ApplicationStatus.APPLIED
    applied_at: datetime | None = None


class ApplicationUpdate(BaseModel):
    company: str | None = None
    role_title: str | None = None
    job_url: str | None = None
    location: str | None = None
    source: str | None = None
    salary_range: str | None = None
    notes: str | None = None
    applied_at: datetime | None = None


class ApplicationStatusUpdate(BaseModel):
    status: ApplicationStatus


class ApplicationRead(ApplicationBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    status: ApplicationStatus
    applied_at: datetime | None
    last_activity_at: datetime
    created_at: datetime
    updated_at: datetime


class ApplicationDetail(ApplicationRead):
    event_count: int
    latest_prediction: GhostingPredictionRead | None = None
