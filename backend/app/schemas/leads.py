from datetime import date, datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field

LeadSource = Literal["call", "walk_in", "whatsapp"]
VehicleWanted = Literal["car", "scooter"]
LeadStage = Literal["new", "contacted", "trial_booked", "converted", "lost"]


class LeadCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    phone: str = Field(..., pattern=r"^[6-9]\d{9}$", description="10-digit Indian mobile number")
    source: LeadSource | None = None
    vehicle_wanted: VehicleWanted | None = None
    has_ll: bool = False
    pickup_address: str | None = Field(default=None, max_length=255)
    follow_up_at: datetime | None = None
    notes: str | None = None


class LeadUpdate(BaseModel):
    stage: LeadStage | None = None
    has_ll: bool | None = None
    pickup_address: str | None = Field(default=None, max_length=255)
    follow_up_at: datetime | None = None
    notes: str | None = None


class LeadConvertRequest(BaseModel):
    course_id: UUID
    dob: date | None = None
    gender: str | None = Field(default=None, max_length=20)