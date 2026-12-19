from decimal import Decimal
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field


class PaymentCreate(BaseModel):
    learner_id: UUID
    enrollment_id: UUID | None = None
    amount: Decimal = Field(..., gt=0)
    category: Literal["course_fee", "extra_lesson", "licence_service", "refresher"]
    mode: Literal["cash", "card", "upi"]
    reference_no: str | None = None
    status: Literal["pending", "paid", "refunded", "failed"] = "paid"


class PaymentStatusUpdate(BaseModel):
    status: Literal["pending", "paid", "refunded", "failed"]


class InvoiceCreate(BaseModel):
    payment_id: UUID
    school_fee: Decimal = Field(..., ge=0)
    gst_amount: Decimal = Field(..., ge=0)
    rto_fee: Decimal = Field(Decimal("0.00"), ge=0)
    pdf_path: str | None = None