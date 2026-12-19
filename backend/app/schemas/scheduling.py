from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel


class LessonCreate(BaseModel):
    learner_id: UUID
    enrollment_id: UUID | None = None
    instructor_id: UUID
    vehicle_id: UUID
    vehicle_kind: Literal["car", "scooter"]
    start_time: datetime
    duration_minutes: Literal[30, 45, 60] | None = None
    home_pickup: bool = False
    is_extra_lesson: bool = False


class LessonStatusUpdate(BaseModel):
    status: Literal["scheduled", "completed", "cancelled", "late_cancelled", "reassigned"]


class LessonReassignRequest(BaseModel):
    instructor_id: UUID | None = None
    vehicle_id: UUID | None = None
    start_time: datetime | None = None
