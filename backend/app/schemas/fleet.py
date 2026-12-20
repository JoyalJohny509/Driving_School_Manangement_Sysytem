from datetime import date, time
from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, model_validator


class InstructorCreate(BaseModel):
    full_name: str = Field(..., min_length=2)
    phone: str = Field(..., min_length=7)
    gender: str | None = None
    shift_start: time
    shift_end: time
    hourly_rate: Decimal = Field(..., ge=0)
    is_available: bool = True
    user_id: UUID | None = None

    @model_validator(mode="after")
    def check_shift(self):
        if self.shift_end <= self.shift_start:
            raise ValueError("shift_end must be after shift_start")
        return self


class InstructorUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2)
    phone: str | None = Field(None, min_length=7)
    gender: str | None = None
    shift_start: time | None = None
    shift_end: time | None = None
    hourly_rate: Decimal | None = Field(None, ge=0)
    is_available: bool | None = None
    is_active: bool | None = None


class VehicleCreate(BaseModel):
    reg_number: str = Field(..., min_length=4)
    model: str = Field(..., min_length=2)
    vehicle_kind: Literal["car", "scooter"]
    is_available: bool = True


class VehicleUpdate(BaseModel):
    model: str | None = Field(None, min_length=2)
    is_available: bool | None = None


class VehicleDocumentCreate(BaseModel):
    doc_type: str = Field(..., min_length=2, examples=["insurance", "puc", "fitness", "rc"])
    doc_number: str | None = None
    expiry_date: date
    file_path: str | None = None


class VehicleCostCreate(BaseModel):
    cost_type: str = Field(..., min_length=2, examples=["fuel", "maintenance", "repair", "service"])
    amount: Decimal = Field(..., ge=0)
    description: str | None = None
    incurred_on: date | None = None