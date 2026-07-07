import uuid
from datetime import datetime
from enum import StrEnum
from typing import Any

from sqlalchemy import DateTime, ForeignKey, Index
from sqlalchemy import Enum as SAEnum
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, CreatedAtMixin, UUIDPKMixin


class ApplicationEventType(StrEnum):
    APPLIED = "applied"
    EMAIL_SENT = "email_sent"
    EMAIL_RECEIVED = "email_received"
    INTERVIEW_SCHEDULED = "interview_scheduled"
    STATUS_CHANGE = "status_change"
    NOTE = "note"


class ApplicationEvent(UUIDPKMixin, CreatedAtMixin, Base):
    __tablename__ = "application_events"
    __table_args__ = (
        Index(
            "ix_application_events_application_id_occurred_at",
            "application_id",
            "occurred_at",
        ),
    )

    application_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("applications.id", ondelete="CASCADE"), nullable=False
    )
    event_type: Mapped[ApplicationEventType] = mapped_column(
        SAEnum(
            ApplicationEventType,
            name="application_event_type",
            native_enum=True,
            values_callable=lambda e: [m.value for m in e],
        ),
        nullable=False,
    )
    payload: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
