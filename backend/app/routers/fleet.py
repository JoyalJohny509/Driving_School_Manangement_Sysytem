from datetime import date, timedelta
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import get_current_user, require_role
from app.services.audit import log_audit
from app.services.notifications import notify
from app.schemas.fleet import (
    InstructorCreate,
    InstructorUpdate,
    VehicleCostCreate,
    VehicleCreate,
    VehicleDocumentCreate,
    VehicleUpdate,
)

router = APIRouter(tags=["Fleet & Instructors"])
IST = ZoneInfo("Asia/Kolkata")


def _serialize_instructor(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "user_id": str(row["user_id"]) if row["user_id"] else None,
        "full_name": row["full_name"],
        "phone": row["phone"],
        "gender": row["gender"],
        "shift_start": row["shift_start"].isoformat(),
        "shift_end": row["shift_end"].isoformat(),
        "hourly_rate": float(row["hourly_rate"]),
        "is_available": row["is_available"],
    }


def _serialize_vehicle(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "reg_number": row["reg_number"],
        "model": row["model"],
        "vehicle_kind": str(row["vehicle_kind"]),
        "is_available": row["is_available"],
        "breakdown_count": row["breakdown_count"],
    }


def _serialize_doc(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "vehicle_id": str(row["vehicle_id"]),
        "reg_number": row.get("reg_number"),
        "doc_type": row["doc_type"],
        "doc_number": row["doc_number"],
        "expiry_date": row["expiry_date"].isoformat(),
        "file_path": row["file_path"],
    }


def _serialize_cost(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "vehicle_id": str(row["vehicle_id"]),
        "cost_type": row["cost_type"],
        "amount": float(row["amount"]),
        "description": row["description"],
        "incurred_on": row["incurred_on"].isoformat(),
    }


# ---------------------------------------------------------------------------
# Instructors
# ---------------------------------------------------------------------------

@router.get("/instructors")
async def list_instructors(
    is_available: bool | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    sql = """
        SELECT id, user_id, full_name, phone, gender, shift_start, shift_end, hourly_rate, is_available
        FROM instructors
    """
    params: dict = {}
    if is_available is not None:
        sql += " WHERE is_available = :is_available"
        params["is_available"] = is_available
    sql += " ORDER BY full_name ASC"

    rows = (await db.execute(text(sql), params)).mappings().all()
    return {"items": [_serialize_instructor(dict(r)) for r in rows], "count": len(rows)}


@router.post("/instructors", status_code=201)
async def create_instructor(
    body: InstructorCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    try:
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO instructors (
                        user_id, full_name, phone, gender, shift_start, shift_end, hourly_rate, is_available
                    )
                    VALUES (
                        :user_id, :full_name, :phone, :gender, :shift_start, :shift_end, :hourly_rate, :is_available
                    )
                    RETURNING id, user_id, full_name, phone, gender, shift_start, shift_end, hourly_rate, is_available
                    """
                ),
                {
                    "user_id": str(body.user_id) if body.user_id else None,
                    "full_name": body.full_name.strip(),
                    "phone": body.phone.strip(),
                    "gender": body.gender,
                    "shift_start": body.shift_start,
                    "shift_end": body.shift_end,
                    "hourly_rate": body.hourly_rate,
                    "is_available": body.is_available,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("INVALID_INSTRUCTOR", "Could not create instructor (check user_id or shift)", status_code=400)

    return _serialize_instructor(dict(row))


@router.patch("/instructors/{instructor_id}")
async def update_instructor(
    instructor_id: UUID,
    body: InstructorUpdate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    updates = body.model_dump(exclude_unset=True)
    if not updates:
        raise AppError("NO_CHANGES", "Provide at least one field to update", status_code=400)

    set_clauses = [f"{col} = :{col}" for col in updates]
    params = {**updates, "id": str(instructor_id)}

    try:
        row = (
            await db.execute(
                text(
                    f"""
                    UPDATE instructors
                    SET {", ".join(set_clauses)}
                    WHERE id = :id
                    RETURNING id, user_id, full_name, phone, gender, shift_start, shift_end, hourly_rate, is_available
                    """
                ),
                params,
            )
        ).mappings().first()
        if not row:
            raise AppError("NOT_FOUND", "Instructor not found", status_code=404)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("INVALID_SHIFT", "shift_end must be greater than shift_start", status_code=400)

    return _serialize_instructor(dict(row))


# ---------------------------------------------------------------------------
# Vehicles
# ---------------------------------------------------------------------------

@router.get("/vehicles")
async def list_vehicles(
    vehicle_kind: Literal["car", "scooter"] | None = Query(None),
    is_available: bool | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    conditions = ["1=1"]
    params: dict = {}
    if vehicle_kind:
        conditions.append("vehicle_kind = :vehicle_kind")
        params["vehicle_kind"] = vehicle_kind
    if is_available is not None:
        conditions.append("is_available = :is_available")
        params["is_available"] = is_available

    rows = (
        await db.execute(
            text(
                f"""
                SELECT id, reg_number, model, vehicle_kind, is_available, breakdown_count
                FROM vehicles
                WHERE {" AND ".join(conditions)}
                ORDER BY reg_number ASC
                """
            ),
            params,
        )
    ).mappings().all()

    return {"items": [_serialize_vehicle(dict(r)) for r in rows], "count": len(rows)}


@router.post("/vehicles", status_code=201)
async def create_vehicle(
    body: VehicleCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    try:
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO vehicles (reg_number, model, vehicle_kind, is_available)
                    VALUES (:reg_number, :model, :vehicle_kind, :is_available)
                    RETURNING id, reg_number, model, vehicle_kind, is_available, breakdown_count
                    """
                ),
                {
                    "reg_number": body.reg_number.strip().upper(),
                    "model": body.model.strip(),
                    "vehicle_kind": body.vehicle_kind,
                    "is_available": body.is_available,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("DUPLICATE_VEHICLE", "A vehicle with this registration number already exists", status_code=409)

    return _serialize_vehicle(dict(row))


@router.patch("/vehicles/{vehicle_id}")
async def update_vehicle(
    vehicle_id: UUID,
    body: VehicleUpdate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    updates = body.model_dump(exclude_unset=True)
    if not updates:
        raise AppError("NO_CHANGES", "Provide at least one field to update", status_code=400)

    set_clauses = [f"{col} = :{col}" for col in updates]
    params = {**updates, "id": str(vehicle_id)}

    row = (
        await db.execute(
            text(
                f"""
                UPDATE vehicles
                SET {", ".join(set_clauses)}
                WHERE id = :id
                RETURNING id, reg_number, model, vehicle_kind, is_available, breakdown_count
                """
            ),
            params,
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Vehicle not found", status_code=404)

    await db.commit()
    return _serialize_vehicle(dict(row))


@router.post("/vehicles/{vehicle_id}/breakdown")
async def report_vehicle_breakdown(
    vehicle_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_role("owner", "office", "instructor")),
):
    vehicle = (
        await db.execute(
            text(
                """
                UPDATE vehicles
                SET is_available = false, breakdown_count = breakdown_count + 1
                WHERE id = :id
                RETURNING id, reg_number, model, vehicle_kind, is_available, breakdown_count
                """
            ),
            {"id": str(vehicle_id)},
        )
    ).mappings().first()
    if not vehicle:
        raise AppError("NOT_FOUND", "Vehicle not found", status_code=404)

    # Find upcoming active lessons impacted by this breakdown
    affected = (
        await db.execute(
            text(
                """
                SELECT l.id, l.learner_id, lr.full_name AS learner_name,
                       lr.user_id AS learner_user_id, lr.parent_user_id AS parent_user_id,
                       lower(l.slot) AS start_time, upper(l.slot) AS end_time, l.status
                FROM lessons l
                JOIN learners lr ON lr.id = l.learner_id
                WHERE l.vehicle_id = :id
                  AND l.status IN ('scheduled', 'reassigned')
                  AND upper(l.slot) > now()
                ORDER BY lower(l.slot) ASC
                """
            ),
            {"id": str(vehicle_id)},
        )
    ).mappings().all()

    notifications_sent = 0
    for r in affected:
        slot_str = r["start_time"].astimezone(IST).strftime("%d %b %Y, %I:%M %p IST")
        if r["learner_user_id"] is not None:
            await notify(
                db=db,
                user_id=r["learner_user_id"],
                notif_type="breakdown_alert",
                message=(
                    f"Heads up: Vehicle {vehicle['model']} ({vehicle['reg_number']}) for your "
                    f"lesson on {slot_str} reported a breakdown. Our team is reassigning your lesson."
                ),
                channel="whatsapp",
                commit=False,
            )
            notifications_sent += 1
        if r["parent_user_id"] is not None:
            await notify(
                db=db,
                user_id=r["parent_user_id"],
                notif_type="breakdown_alert",
                message=(
                    f"Heads up: Vehicle {vehicle['model']} ({vehicle['reg_number']}) for "
                    f"{r['learner_name']}'s lesson on {slot_str} reported a breakdown. "
                    f"Our team is reassigning it."
                ),
                channel="whatsapp",
                commit=False,
            )
            notifications_sent += 1

    await log_audit(
        db=db,
        actor_user_id=current_user.get("id"),
        action="vehicle_breakdown_reported",
        entity_type="vehicle",
        entity_id=vehicle_id,
        payload={
            "reg_number": vehicle["reg_number"],
            "affected_lessons_count": len(affected),
            "notifications_sent": notifications_sent,
        },
        commit=False,
    )

    await db.commit()

    return {
        "vehicle": _serialize_vehicle(dict(vehicle)),
        "affected_lessons_count": len(affected),
        "notifications_sent": notifications_sent,
        "affected_lessons": [
            {
                "id": str(r["id"]),
                "learner_id": str(r["learner_id"]),
                "learner_name": r["learner_name"],
                "start_time": r["start_time"].astimezone(IST).isoformat(),
                "end_time": r["end_time"].astimezone(IST).isoformat(),
                "status": str(r["status"]),
            }
            for r in affected
        ],
    }


# ---------------------------------------------------------------------------
# Vehicle Documents
# ---------------------------------------------------------------------------

@router.get("/vehicles/documents/expiring")
async def list_expiring_documents(
    days: int = Query(30, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    cutoff = date.today() + timedelta(days=days)
    rows = (
        await db.execute(
            text(
                """
                SELECT d.id, d.vehicle_id, v.reg_number, d.doc_type, d.doc_number, d.expiry_date, d.file_path
                FROM vehicle_documents d
                JOIN vehicles v ON v.id = d.vehicle_id
                WHERE d.expiry_date <= :cutoff
                ORDER BY d.expiry_date ASC
                """
            ),
            {"cutoff": cutoff},
        )
    ).mappings().all()

    return {
        "cutoff_date": cutoff.isoformat(),
        "count": len(rows),
        "items": [_serialize_doc(dict(r)) for r in rows],
    }


@router.get("/vehicles/{vehicle_id}/documents")
async def list_vehicle_documents(
    vehicle_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    rows = (
        await db.execute(
            text(
                """
                SELECT id, vehicle_id, doc_type, doc_number, expiry_date, file_path
                FROM vehicle_documents
                WHERE vehicle_id = :vehicle_id
                ORDER BY expiry_date ASC
                """
            ),
            {"vehicle_id": str(vehicle_id)},
        )
    ).mappings().all()

    return {"items": [_serialize_doc(dict(r)) for r in rows], "count": len(rows)}


@router.post("/vehicles/{vehicle_id}/documents", status_code=201)
async def add_vehicle_document(
    vehicle_id: UUID,
    body: VehicleDocumentCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    exists = (
        await db.execute(text("SELECT 1 FROM vehicles WHERE id = :id"), {"id": str(vehicle_id)})
    ).first()
    if not exists:
        raise AppError("NOT_FOUND", "Vehicle not found", status_code=404)

    row = (
        await db.execute(
            text(
                """
                INSERT INTO vehicle_documents (vehicle_id, doc_type, doc_number, expiry_date, file_path)
                VALUES (:vehicle_id, :doc_type, :doc_number, :expiry_date, :file_path)
                RETURNING id, vehicle_id, doc_type, doc_number, expiry_date, file_path
                """
            ),
            {
                "vehicle_id": str(vehicle_id),
                "doc_type": body.doc_type.strip().lower(),
                "doc_number": body.doc_number,
                "expiry_date": body.expiry_date,
                "file_path": body.file_path,
            },
        )
    ).mappings().one()
    await db.commit()

    return _serialize_doc(dict(row))


# ---------------------------------------------------------------------------
# Vehicle Costs
# ---------------------------------------------------------------------------

@router.get("/vehicles/{vehicle_id}/costs")
async def list_vehicle_costs(
    vehicle_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    rows = (
        await db.execute(
            text(
                """
                SELECT id, vehicle_id, cost_type, amount, description, incurred_on
                FROM vehicle_costs
                WHERE vehicle_id = :vehicle_id
                ORDER BY incurred_on DESC
                """
            ),
            {"vehicle_id": str(vehicle_id)},
        )
    ).mappings().all()

    total = sum(float(r["amount"]) for r in rows)
    return {
        "vehicle_id": str(vehicle_id),
        "total_amount": round(total, 2),
        "count": len(rows),
        "items": [_serialize_cost(dict(r)) for r in rows],
    }


@router.post("/vehicles/{vehicle_id}/costs", status_code=201)
async def add_vehicle_cost(
    vehicle_id: UUID,
    body: VehicleCostCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    exists = (
        await db.execute(text("SELECT 1 FROM vehicles WHERE id = :id"), {"id": str(vehicle_id)})
    ).first()
    if not exists:
        raise AppError("NOT_FOUND", "Vehicle not found", status_code=404)

    row = (
        await db.execute(
            text(
                """
                INSERT INTO vehicle_costs (vehicle_id, cost_type, amount, description, incurred_on)
                VALUES (:vehicle_id, :cost_type, :amount, :description, COALESCE(:incurred_on, CURRENT_DATE))
                RETURNING id, vehicle_id, cost_type, amount, description, incurred_on
                """
            ),
            {
                "vehicle_id": str(vehicle_id),
                "cost_type": body.cost_type.strip().lower(),
                "amount": body.amount,
                "description": body.description,
                "incurred_on": body.incurred_on,
            },
        )
    ).mappings().one()
    await db.commit()

    return _serialize_cost(dict(row))