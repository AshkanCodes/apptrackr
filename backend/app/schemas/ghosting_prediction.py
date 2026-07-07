import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.ghosting_prediction import GhostingRiskLevel


class GhostingPredictionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    risk_score: int
    risk_level: GhostingRiskLevel
    reasoning: str
    suggested_action: str
    model: str
    input_hash: str | None
    created_at: datetime
