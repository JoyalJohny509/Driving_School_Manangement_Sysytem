from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field


class FineCreate(BaseModel):
    vehicle_id: UUID
    fine_time: datetime
    amount: Decimal = Field(..., gt=0)
    reason: str = Field(..., min_length=2)


class LicenceTrackingUpsert(BaseModel):
    stage: Literal[
        "docs_collected",
        "ll_applied",
        "ll_issued",
        "waiting_30_days",
        "test_booked",
        "passed",
        "failed",
    ]
    ll_number: str | None = None
    ll_issued_date: date | None = None
    test_date: date | None = None
    test_vehicle_id: UUID | None = None
    attempt_count: int = Field(0, ge=0)


class LessonNoteCreate(BaseModel):
    client_id: UUID
    skills_practised: list[str] = Field(default_factory=list)
    rating: int | None = Field(None, ge=1, le=5)
    notes: str | None = None