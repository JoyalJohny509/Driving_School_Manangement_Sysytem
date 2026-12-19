from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import get_current_user, require_role
from app.schemas.billing import InvoiceCreate, PaymentCreate, PaymentStatusUpdate
from app.services.pdf import render_invoice_pdf

router = APIRouter(tags=["Billing & Invoices"])


def _serialize_payment(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "enrollment_id": str(row["enrollment_id"]) if row["enrollment_id"] else None,
        "learner_id": str(row["learner_id"]),
        "learner_name": row.get("learner_name"),
        "amount": float(row["amount"]),
        "category": str(row["category"]),
        "mode": str(row["mode"]),
        "reference_no": row["reference_no"],
        "status": row["status"],
        "paid_at": row["paid_at"].isoformat(),
    }


def _serialize_invoice(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "invoice_number": row["invoice_number"],
        "payment_id": str(row["payment_id"]),
        "learner_id": str(row["learner_id"]),
        "learner_name": row.get("learner_name"),
        "school_fee": float(row["school_fee"]),
        "gst_amount": float(row["gst_amount"]),
        "rto_fee": float(row["rto_fee"]),
        "total_amount": float(row["total_amount"]),
        "pdf_path": row["pdf_path"],
        "issued_at": row["issued_at"].isoformat(),
    }


# ---------------------------------------------------------------------------
# Payments
# ---------------------------------------------------------------------------

@router.get("/payments")
async def list_payments(
    learner_id: UUID | None = Query(None),
    status: Literal["pending", "paid", "refunded", "failed"] | None = Query(None),
    category: Literal["course_fee", "extra_lesson", "licence_service", "refresher"] | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    conditions = ["1=1"]
    params: dict = {}
    if learner_id:
        conditions.append("p.learner_id = :learner_id")
        params["learner_id"] = str(learner_id)
    if status:
        conditions.append("p.status = :status")
        params["status"] = status
    if category:
        conditions.append("p.category = :category")
        params["category"] = category

    rows = (
        await db.execute(
            text(
                f"""
                SELECT p.id, p.enrollment_id, p.learner_id, p.amount, p.category,
                       p.mode, p.reference_no, p.status, p.paid_at,
                       lr.full_name AS learner_name
                FROM payments p
                JOIN learners lr ON lr.id = p.learner_id
                WHERE {" AND ".join(conditions)}
                ORDER BY p.paid_at DESC
                LIMIT 200
                """
            ),
            params,
        )
    ).mappings().all()

    total_paid = sum(float(r["amount"]) for r in rows if r["status"] == "paid")
    return {
        "count": len(rows),
        "total_paid": round(total_paid, 2),
        "items": [_serialize_payment(dict(r)) for r in rows],
    }


@router.post("/payments", status_code=201)
async def create_payment(
    body: PaymentCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    learner = (
        await db.execute(text("SELECT id FROM learners WHERE id = :id"), {"id": str(body.learner_id)})
    ).first()
    if not learner:
        raise AppError("NOT_FOUND", "Learner not found", status_code=404)

    try:
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO payments (enrollment_id, learner_id, amount, category, mode, reference_no, status)
                    VALUES (:enrollment_id, :learner_id, :amount, :category, :mode, :reference_no, :status)
                    RETURNING id, enrollment_id, learner_id, amount, category, mode, reference_no, status, paid_at
                    """
                ),
                {
                    "enrollment_id": str(body.enrollment_id) if body.enrollment_id else None,
                    "learner_id": str(body.learner_id),
                    "amount": body.amount,
                    "category": body.category,
                    "mode": body.mode,
                    "reference_no": body.reference_no,
                    "status": body.status,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("INVALID_PAYMENT", "Invalid enrollment or payment details", status_code=400)

    return _serialize_payment(dict(row))


@router.patch("/payments/{payment_id}/status")
async def update_payment_status(
    payment_id: UUID,
    body: PaymentStatusUpdate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    row = (
        await db.execute(
            text(
                """
                UPDATE payments
                SET status = :status
                WHERE id = :id
                RETURNING id, enrollment_id, learner_id, amount, category, mode, reference_no, status, paid_at
                """
            ),
            {"id": str(payment_id), "status": body.status},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Payment not found", status_code=404)

    await db.commit()
    return _serialize_payment(dict(row))


# ---------------------------------------------------------------------------
# Invoices
# ---------------------------------------------------------------------------

@router.get("/invoices")
async def list_invoices(
    learner_id: UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    sql = """
        SELECT i.id, i.invoice_number, i.payment_id, i.learner_id,
               i.school_fee, i.gst_amount, i.rto_fee, i.total_amount,
               i.pdf_path, i.issued_at, lr.full_name AS learner_name
        FROM invoices i
        JOIN learners lr ON lr.id = i.learner_id
    """
    params: dict = {}
    if learner_id:
        sql += " WHERE i.learner_id = :learner_id"
        params["learner_id"] = str(learner_id)
    sql += " ORDER BY i.invoice_number DESC LIMIT 200"

    rows = (await db.execute(text(sql), params)).mappings().all()
    return {"count": len(rows), "items": [_serialize_invoice(dict(r)) for r in rows]}


@router.post("/invoices", status_code=201)
async def create_invoice(
    body: InvoiceCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    payment = (
        await db.execute(
            text("SELECT id, learner_id FROM payments WHERE id = :id"),
            {"id": str(body.payment_id)},
        )
    ).mappings().first()
    if not payment:
        raise AppError("NOT_FOUND", "Payment not found", status_code=404)

    total_amount = body.school_fee + body.gst_amount + body.rto_fee

    try:
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO invoices (
                        payment_id, learner_id, school_fee, gst_amount, rto_fee, total_amount, pdf_path
                    )
                    VALUES (
                        :payment_id, :learner_id, :school_fee, :gst_amount, :rto_fee, :total_amount, :pdf_path
                    )
                    RETURNING id, invoice_number, payment_id, learner_id,
                              school_fee, gst_amount, rto_fee, total_amount, pdf_path, issued_at
                    """
                ),
                {
                    "payment_id": str(body.payment_id),
                    "learner_id": str(payment["learner_id"]),
                    "school_fee": body.school_fee,
                    "gst_amount": body.gst_amount,
                    "rto_fee": body.rto_fee,
                    "total_amount": total_amount,
                    "pdf_path": body.pdf_path,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("DUPLICATE_INVOICE", "An invoice already exists for this payment", status_code=409)

    return _serialize_invoice(dict(row))


@router.get("/invoices/{invoice_id}/pdf")
async def download_invoice_pdf(
    invoice_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    row = (
        await db.execute(
            text(
                """
                SELECT
                    inv.invoice_number, inv.issued_at, inv.school_fee, inv.gst_amount,
                    inv.rto_fee, inv.total_amount,
                    p.mode AS payment_mode, p.category, p.reference_no, p.status,
                    lr.full_name AS learner_name, lr.phone AS learner_phone,
                    lr.address AS learner_address,
                    c.name AS course_name
                FROM invoices inv
                JOIN payments p ON p.id = inv.payment_id
                JOIN learners lr ON lr.id = inv.learner_id
                LEFT JOIN enrollments e ON e.id = p.enrollment_id
                LEFT JOIN courses c ON c.id = e.course_id
                WHERE inv.id = :id
                """
            ),
            {"id": str(invoice_id)},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Invoice not found", status_code=404)

    pdf_bytes = render_invoice_pdf(dict(row))
    filename = f"INV-{int(row['invoice_number']):05d}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )