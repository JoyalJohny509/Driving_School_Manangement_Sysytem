from datetime import date, timedelta
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError, get_sqlstate
from app.core.security import get_current_user, require_roles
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
        "is_available": bool(row["is_available"]),
        "is_active": bool(row.get("is_active", True)),
    }


def _serialize_vehicle(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "reg_number": row["reg_number"],
        "model": row["model"],
        "vehicle_kind": str(row["vehicle_kind"]),
        "is_available": bool(row["is_available"]),
        "breakdown_count": int(row["breakdown_count"]),
        "fuel_total": float(row.get("fuel_total") or 0),
        "repair_total": float(row.get("repair_total") or 0),
        "last_service_date": row["last_service_date"].isoformat() if row.get("last_service_date") else None,
        "insurance_expiry": row["insurance_expiry"].isoformat() if row.get("insurance_expiry") else None,
        "puc_expiry": row["puc_expiry"].isoformat() if row.get("puc_expiry") else None,
        "fitness_expiry": row["fitness_expiry"].isoformat() if row.get("fitness_expiry") else None,
        "next_expiry_date": row["next_expiry_date"].isoformat() if row.get("next_expiry_date") else None,
        "recent_instructor_name": row.get("recent_instructor_name"),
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
    include_inactive: bool = Query(True),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    sql = """
        SELECT ip.user_id AS id, ip.user_id, u.full_name, u.phone, u.is_active,
               ip.gender, ip.shift_start, ip.shift_end, ip.hourly_rate, ip.is_available
        FROM instructor_profiles ip
        JOIN users u ON u.id = ip.user_id
        WHERE 1=1
    """
    params: dict = {}
    if not include_inactive:
        sql += " AND u.is_active = true"
    if is_available is not None:
        sql += " AND ip.is_available = :is_available"
        params["is_available"] = is_available
    sql += " ORDER BY u.is_active DESC, u.full_name ASC"

    rows = (await db.execute(text(sql), params)).mappings().all()
    return {"items": [_serialize_instructor(dict(r)) for r in rows], "count": len(rows)}


@router.post("/instructors", status_code=201)
async def create_instructor(
    body: InstructorCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("owner", "office")),
):
    phone = body.phone.strip()
    try:
        if body.user_id:
            uid = str(body.user_id)
            u_row = (await db.execute(text("SELECT id, full_name, phone FROM users WHERE id = :id"), {"id": uid})).mappings().first()
            if not u_row:
                raise AppError("NOT_FOUND", "Referenced user not found", status_code=404, field="user_id")
            full_name, phone = u_row["full_name"], u_row["phone"]
        else:
            existing = (await db.execute(text("SELECT id, full_name, phone FROM users WHERE phone = :phone LIMIT 1"), {"phone": phone})).mappings().first()
            if existing:
                uid, full_name, phone = str(existing["id"]), existing["full_name"], existing["phone"]
            else:
                u_new = (
                    await db.execute(
                        text("INSERT INTO users (full_name, phone, email, password_hash, is_active) VALUES (:full_name, :phone, NULL, NULL, TRUE) RETURNING id, full_name, phone"),
                        {"full_name": body.full_name.strip(), "phone": phone},
                    )
                ).mappings().one()
                uid, full_name, phone = str(u_new["id"]), u_new["full_name"], u_new["phone"]

        role_id = (await db.execute(text("SELECT id FROM roles WHERE name = 'instructor' LIMIT 1"))).scalar_one()
        await db.execute(
            text("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (:user_id, :role_id, :assigned_by) ON CONFLICT (user_id, role_id) DO NOTHING"),
            {"user_id": uid, "role_id": role_id, "assigned_by": str(current_user["id"])},
        )
        ip_row = (
            await db.execute(
                text(
                    """
                    INSERT INTO instructor_profiles (user_id, gender, shift_start, shift_end, hourly_rate, is_available)
                    VALUES (:user_id, :gender, :shift_start, :shift_end, :hourly_rate, :is_available)
                    RETURNING user_id, gender, shift_start, shift_end, hourly_rate, is_available
                    """
                ),
                {"user_id": uid, "gender": body.gender, "shift_start": body.shift_start, "shift_end": body.shift_end, "hourly_rate": body.hourly_rate, "is_available": body.is_available},
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        if get_sqlstate(err) == "23505":
            raise AppError("DUPLICATE_INSTRUCTOR", "Instructor profile already exists for this user", status_code=409)
        raise AppError("INVALID_INSTRUCTOR", "Could not create instructor (check user_id or shift)", status_code=422)

    return _serialize_instructor({"id": ip_row["user_id"], "user_id": ip_row["user_id"], "full_name": full_name, "phone": phone, "gender": ip_row["gender"], "shift_start": ip_row["shift_start"], "shift_end": ip_row["shift_end"], "hourly_rate": ip_row["hourly_rate"], "is_available": ip_row["is_available"]})


@router.patch("/instructors/{instructor_id}")
async def update_instructor(
    instructor_id: UUID,
    body: InstructorUpdate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    updates = body.model_dump(exclude_unset=True)
    if not updates:
        raise AppError("NO_CHANGES", "Provide at least one field to update", status_code=400)
    user_updates = {k: v for k, v in updates.items() if k in ("full_name", "phone", "is_active")}
    prof_updates = {k: v for k, v in updates.items() if k not in ("full_name", "phone", "is_active")}
    try:
        if user_updates:
            await db.execute(text(f"UPDATE users SET {', '.join(f'{c} = :{c}' for c in user_updates)} WHERE id = :id"), {**user_updates, "id": str(instructor_id)})
        if prof_updates:
            await db.execute(text(f"UPDATE instructor_profiles SET {', '.join(f'{c} = :{c}' for c in prof_updates)} WHERE user_id = :id"), {**prof_updates, "id": str(instructor_id)})
        row = (
            await db.execute(
                text(
                    """
                    SELECT ip.user_id AS id, ip.user_id, u.full_name, u.phone, u.is_active,
                           ip.gender, ip.shift_start, ip.shift_end, ip.hourly_rate, ip.is_available
                    FROM instructor_profiles ip JOIN users u ON u.id = ip.user_id
                    WHERE ip.user_id = :id
                    """
                ),
                {"id": str(instructor_id)},
            )
        ).mappings().first()
        if not row:
            raise AppError("NOT_FOUND", "Instructor not found", status_code=404)
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("INVALID_SHIFT", "shift_end must be greater than shift_start", status_code=422)
    return _serialize_instructor(dict(row))


@router.post("/instructors/{instructor_id}/sick-day")
async def report_instructor_sick_day(
    instructor_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("owner", "office")),
):
    updated = (await db.execute(text("UPDATE instructor_profiles SET is_available = false WHERE user_id = :id RETURNING user_id"), {"id": str(instructor_id)})).first()
    if not updated:
        raise AppError("NOT_FOUND", "Instructor not found", status_code=404)

    instructor = (
        await db.execute(
            text(
                """
                SELECT ip.user_id AS id, ip.user_id, u.full_name, u.phone, u.is_active,
                       ip.gender, ip.shift_start, ip.shift_end, ip.hourly_rate, ip.is_available
                FROM instructor_profiles ip JOIN users u ON u.id = ip.user_id
                WHERE ip.user_id = :id
                """
            ),
            {"id": str(instructor_id)},
        )
    ).mappings().one()

    affected = (
        await db.execute(
            text(
                """
                SELECT l.id, l.learner_id, l.slot, lu.full_name AS learner_name,
                       lp.user_id AS learner_user_id, NULL::uuid AS parent_user_id,
                       lower(l.slot) AS start_time, upper(l.slot) AS end_time, l.status
                FROM lessons l
                JOIN learner_profiles lp ON lp.user_id = l.learner_id
                JOIN users lu ON lu.id = lp.user_id
                WHERE l.instructor_id = :id
                  AND l.status IN ('scheduled', 'reassigned')
                  AND upper(l.slot) > now()
                ORDER BY lower(l.slot) ASC
                """
            ),
            {"id": str(instructor_id)},
        )
    ).mappings().all()

    reassigned_items, unassigned_items, notifications_sent = [], [], 0
    for r in affected:
        start_ist = r["start_time"].astimezone(IST)
        end_ist = r["end_time"].astimezone(IST)
        replacement = (
            await db.execute(
                text(
                    """
                    SELECT ip.user_id AS id, iu.full_name
                    FROM instructor_profiles ip JOIN users iu ON iu.id = ip.user_id
                    WHERE ip.is_available = true AND iu.is_active = true
                      AND ip.user_id <> :old_id
                      AND ip.shift_start <= :start_t AND ip.shift_end >= :end_t
                      AND NOT EXISTS (
                          SELECT 1 FROM lessons l2
                          WHERE l2.instructor_id = ip.user_id
                            AND l2.status IN ('scheduled', 'reassigned')
                            AND l2.slot && :slot
                      )
                    ORDER BY iu.full_name ASC LIMIT 1
                    """
                ),
                {"old_id": str(instructor_id), "start_t": start_ist.time(), "end_t": end_ist.time(), "slot": r["slot"]},
            )
        ).mappings().first()

        slot_str = start_ist.strftime("%d %b %Y, %I:%M %p IST")
        if replacement:
            await db.execute(
                text("UPDATE lessons SET instructor_id = :new_id, status = 'reassigned' WHERE id = :lid"),
                {"new_id": str(replacement["id"]), "lid": str(r["id"])},
            )
            msg_learner = (
                f"Schedule update: Instructor {instructor['full_name']} is on sick leave. "
                f"Your lesson on {slot_str} has been moved to {replacement['full_name']}."
            )
            reassigned_items.append(
                {
                    "lesson_id": str(r["id"]),
                    "learner_name": r["learner_name"],
                    "start_time": start_ist.isoformat(),
                    "new_instructor_id": str(replacement["id"]),
                    "new_instructor_name": replacement["full_name"],
                }
            )
        else:
            msg_learner = (
                f"Schedule update: Instructor {instructor['full_name']} is on sick leave "
                f"for your lesson on {slot_str}. Our team will contact you to reschedule."
            )
            unassigned_items.append(
                {
                    "lesson_id": str(r["id"]),
                    "learner_name": r["learner_name"],
                    "start_time": start_ist.isoformat(),
                }
            )

        if r["learner_user_id"] is not None:
            await notify(db, r["learner_user_id"], "instructor_sick_day", msg_learner, channel="whatsapp", commit=False)
            notifications_sent += 1
        if r["parent_user_id"] is not None:
            await notify(
                db,
                r["parent_user_id"],
                "instructor_sick_day",
                f"({r['learner_name']}) {msg_learner}",
                channel="whatsapp",
                commit=False,
            )
            notifications_sent += 1

    await log_audit(
        db=db,
        actor_user_id=current_user.get("id"),
        action="instructor_sick_day",
        entity_type="instructor",
        entity_id=instructor_id,
        payload={
            "instructor_name": instructor["full_name"],
            "affected_count": len(affected),
            "reassigned_count": len(reassigned_items),
            "unassigned_count": len(unassigned_items),
            "notifications_sent": notifications_sent,
        },
        commit=False,
    )
    await db.commit()

    return {
        "instructor": _serialize_instructor(dict(instructor)),
        "affected_lessons_count": len(affected),
        "reassigned_count": len(reassigned_items),
        "unassigned_count": len(unassigned_items),
        "notifications_sent": notifications_sent,
        "reassigned": reassigned_items,
        "unassigned": unassigned_items,
    }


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
        conditions.append("v.vehicle_kind = :vehicle_kind")
        params["vehicle_kind"] = vehicle_kind
    if is_available is not None:
        conditions.append("v.is_available = :is_available")
        params["is_available"] = is_available

    rows = (
        await db.execute(
            text(
                f"""
                SELECT
                    v.id, v.reg_number, v.model, v.vehicle_kind, v.is_available, v.breakdown_count,
                    COALESCE((SELECT SUM(vc.amount) FROM vehicle_costs vc WHERE vc.vehicle_id = v.id AND vc.cost_type = 'fuel'), 0) AS fuel_total,
                    COALESCE((SELECT SUM(vc.amount) FROM vehicle_costs vc WHERE vc.vehicle_id = v.id AND vc.cost_type IN ('repair', 'service', 'tyre')), 0) AS repair_total,
                    (SELECT MAX(vc.incurred_on) FROM vehicle_costs vc WHERE vc.vehicle_id = v.id AND vc.cost_type IN ('service', 'repair')) AS last_service_date,
                    (SELECT MAX(vd.expiry_date) FROM vehicle_documents vd WHERE vd.vehicle_id = v.id AND LOWER(vd.doc_type) = 'insurance') AS insurance_expiry,
                    (SELECT MAX(vd.expiry_date) FROM vehicle_documents vd WHERE vd.vehicle_id = v.id AND LOWER(vd.doc_type) = 'puc') AS puc_expiry,
                    (SELECT MAX(vd.expiry_date) FROM vehicle_documents vd WHERE vd.vehicle_id = v.id AND LOWER(vd.doc_type) = 'fitness') AS fitness_expiry,
                    (SELECT MIN(vd.expiry_date) FROM vehicle_documents vd WHERE vd.vehicle_id = v.id) AS next_expiry_date,
                    (
                        SELECT iu.full_name
                        FROM lessons l
                        JOIN users iu ON iu.id = l.instructor_id
                        WHERE l.vehicle_id = v.id
                        ORDER BY lower(l.slot) DESC
                        LIMIT 1
                    ) AS recent_instructor_name
                FROM vehicles v
                WHERE {" AND ".join(conditions)}
                ORDER BY v.reg_number ASC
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
    _: dict = Depends(require_roles("owner", "office")),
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
    _: dict = Depends(require_roles("owner", "office")),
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
    current_user: dict = Depends(require_roles("owner", "office", "instructor")),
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
                SELECT l.id, l.learner_id, l.vehicle_kind, l.slot, lu.full_name AS learner_name,
                       lp.user_id AS learner_user_id, NULL::uuid AS parent_user_id,
                       lower(l.slot) AS start_time, upper(l.slot) AS end_time, l.status
                FROM lessons l
                JOIN learner_profiles lp ON lp.user_id = l.learner_id
                JOIN users lu ON lu.id = lp.user_id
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
    reassigned_items = []
    unassigned_items = []
    affected_out = []

    for r in affected:
        start_ist = r["start_time"].astimezone(IST)
        end_ist = r["end_time"].astimezone(IST)
        slot_str = start_ist.strftime("%d %b %Y, %I:%M %p IST")

        replacement = (
            await db.execute(
                text(
                    """
                    SELECT v.id, v.reg_number, v.model
                    FROM vehicles v
                    WHERE v.is_available = true
                      AND v.id <> :old_id
                      AND v.vehicle_kind = :vkind
                      AND NOT EXISTS (
                          SELECT 1 FROM lessons l2
                          WHERE l2.vehicle_id = v.id
                            AND l2.status IN ('scheduled', 'reassigned')
                            AND l2.slot && :slot
                      )
                    ORDER BY v.breakdown_count ASC, v.reg_number ASC
                    LIMIT 1
                    """
                ),
                {
                    "old_id": str(vehicle_id),
                    "vkind": r["vehicle_kind"],
                    "slot": r["slot"],
                },
            )
        ).mappings().first()

        new_status = str(r["status"])
        if replacement:
            await db.execute(
                text("UPDATE lessons SET vehicle_id = :new_vid, status = 'reassigned' WHERE id = :lid"),
                {"new_vid": str(replacement["id"]), "lid": str(r["id"])},
            )
            new_status = "reassigned"
            msg_learner = (
                f"Vehicle update: {vehicle['model']} ({vehicle['reg_number']}) for your lesson "
                f"on {slot_str} broke down. Your lesson has been moved to "
                f"{replacement['model']} ({replacement['reg_number']})."
            )
            reassigned_items.append(
                {
                    "lesson_id": str(r["id"]),
                    "learner_name": r["learner_name"],
                    "start_time": start_ist.isoformat(),
                    "new_vehicle_id": str(replacement["id"]),
                    "new_vehicle_reg": replacement["reg_number"],
                }
            )
        else:
            msg_learner = (
                f"Heads up: Vehicle {vehicle['model']} ({vehicle['reg_number']}) for your "
                f"lesson on {slot_str} reported a breakdown. Our team is reassigning your lesson."
            )
            unassigned_items.append(
                {
                    "lesson_id": str(r["id"]),
                    "learner_name": r["learner_name"],
                    "start_time": start_ist.isoformat(),
                }
            )

        if r["learner_user_id"] is not None:
            await notify(
                db=db,
                user_id=r["learner_user_id"],
                notif_type="breakdown_alert",
                message=msg_learner,
                channel="whatsapp",
                commit=False,
            )
            notifications_sent += 1
        if r["parent_user_id"] is not None:
            await notify(
                db=db,
                user_id=r["parent_user_id"],
                notif_type="breakdown_alert",
                message=f"({r['learner_name']}) {msg_learner}",
                channel="whatsapp",
                commit=False,
            )
            notifications_sent += 1

        affected_out.append(
            {
                "id": str(r["id"]),
                "learner_id": str(r["learner_id"]),
                "learner_name": r["learner_name"],
                "start_time": start_ist.isoformat(),
                "end_time": end_ist.isoformat(),
                "status": new_status,
                "new_vehicle_reg": replacement["reg_number"] if replacement else None,
            }
        )

    await log_audit(
        db=db,
        actor_user_id=current_user.get("id"),
        action="vehicle_breakdown_reported",
        entity_type="vehicle",
        entity_id=vehicle_id,
        payload={
            "reg_number": vehicle["reg_number"],
            "affected_lessons_count": len(affected),
            "reassigned_count": len(reassigned_items),
            "unassigned_count": len(unassigned_items),
            "notifications_sent": notifications_sent,
        },
        commit=False,
    )

    await db.commit()

    return {
        "vehicle": _serialize_vehicle(dict(vehicle)),
        "affected_lessons_count": len(affected),
        "reassigned_count": len(reassigned_items),
        "unassigned_count": len(unassigned_items),
        "notifications_sent": notifications_sent,
        "reassigned": reassigned_items,
        "unassigned": unassigned_items,
        "affected_lessons": affected_out,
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
    _: dict = Depends(require_roles("owner", "office")),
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
    _: dict = Depends(require_roles("owner", "office")),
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