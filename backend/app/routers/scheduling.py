from datetime import date, datetime, time, timedelta
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError, get_sqlstate
from app.core.security import get_current_user, require_roles
from app.schemas.scheduling import LessonCreate, LessonReassignRequest, LessonStatusUpdate

router = APIRouter(tags=["Scheduling & Lessons"])

IST = ZoneInfo("Asia/Kolkata")
DURATION_MAP = {"car": timedelta(minutes=45), "scooter": timedelta(minutes=30)}


def _normalize_ist(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=IST)
    return dt.astimezone(IST)


def _validate_ist_window(start_ist: datetime, end_ist: datetime) -> None:
    if start_ist.date() != end_ist.date():
        raise AppError("INVALID_SLOT", "Lesson cannot cross midnight IST", status_code=400)
    if start_ist.time() < time(6, 0) or end_ist.time() > time(20, 0):
        raise AppError(
            "OUTSIDE_OPERATING_HOURS",
            "Lessons must be scheduled between 06:00 and 20:00 IST",
            status_code=422,
        )


def _handle_slot_integrity_error(err: IntegrityError) -> None:
    msg = str(err.orig)
    sqlstate = get_sqlstate(err)
    if sqlstate == "23P01":
        if "no_instructor_overlap" in msg:
            raise AppError("SLOT_TAKEN", "Instructor is already booked for this time slot (no_instructor_overlap)", status_code=409, field="instructor_id")
        if "no_vehicle_overlap" in msg:
            raise AppError("SLOT_TAKEN", "Vehicle is already booked for this time slot (no_vehicle_overlap)", status_code=409, field="vehicle_id")
        raise AppError("SLOT_TAKEN", "Time slot overlaps an existing booking", status_code=409)
    if sqlstate == "23514":
        if "no lessons remaining" in msg.lower():
            raise AppError("NO_LESSONS_REMAINING", "Enrollment has 0 lessons remaining", status_code=409, field="enrollment_id")
        if "lessons_slot_within_ist_hours" in msg:
            raise AppError("OUTSIDE_OPERATING_HOURS", "Lessons must be scheduled between 06:00 and 20:00 IST", status_code=422, field="start_time")
        if "lessons_slot_duration" in msg:
            raise AppError("INVALID_SLOT_DURATION", "Invalid lesson duration for vehicle type", status_code=422, field="duration_minutes")
        raise AppError("VALIDATION_ERROR", msg.split("\n")[0], status_code=422)
    if sqlstate == "23503":
        raise AppError("INVALID_REFERENCE", "Referenced learner, instructor, vehicle, or enrollment does not exist", status_code=404)
    raise AppError("SLOT_TAKEN", "Could not save lesson due to a database constraint", status_code=409)


def _serialize_lesson(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "enrollment_id": str(row["enrollment_id"]) if row["enrollment_id"] else None,
        "learner_id": str(row["learner_id"]),
        "learner_name": row.get("learner_name"),
        "instructor_id": str(row["instructor_id"]),
        "instructor_name": row.get("instructor_name"),
        "vehicle_id": str(row["vehicle_id"]),
        "vehicle_reg": row.get("vehicle_reg"),
        "vehicle_model": row.get("vehicle_model"),
        "vehicle_kind": str(row["vehicle_kind"]),
        "start_time": row["start_time"].astimezone(IST).isoformat(),
        "end_time": row["end_time"].astimezone(IST).isoformat(),
        "status": str(row["status"]),
        "home_pickup": row["home_pickup"],
        "is_extra_lesson": row["is_extra_lesson"],
        "created_at": row["created_at"].isoformat(),
    }


@router.get("/slots")
async def get_available_slots(
    slot_date: date = Query(..., alias="date", description="Date in YYYY-MM-DD (IST)"),
    vehicle_kind: Literal["car", "scooter"] = Query("car"),
    duration_minutes: int | None = Query(None, description="Optional override (60 min for car refresher)"),
    woman_instructor: bool = Query(False, description="Filter to female instructors only"),
    home_pickup: bool = Query(False, description="Request home pickup availability"),
    instructor_id: UUID | None = Query(None),
    vehicle_id: UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    if duration_minutes is not None:
        if vehicle_kind == "car" and duration_minutes not in (45, 60):
            raise AppError("INVALID_SLOT_DURATION", "Car lessons must be 45 minutes (or 60 minutes for refresher)", status_code=422)
        if vehicle_kind == "scooter" and duration_minutes != 30:
            raise AppError("INVALID_SLOT_DURATION", "Scooter lessons must be 30 minutes", status_code=422)
        duration = timedelta(minutes=duration_minutes)
    else:
        duration = DURATION_MAP[vehicle_kind]
    day_start = datetime.combine(slot_date, time(6, 0), tzinfo=IST)
    day_end = datetime.combine(slot_date, time(20, 0), tzinfo=IST)

    # Fetch available instructors
    inst_sql = """
        SELECT ip.user_id AS id, u.full_name, ip.gender, ip.shift_start, ip.shift_end
        FROM instructor_profiles ip
        JOIN users u ON u.id = ip.user_id
        WHERE ip.is_available = true AND u.is_active = true
    """
    inst_params: dict = {}
    if woman_instructor:
        inst_sql += " AND LOWER(COALESCE(ip.gender, '')) = 'female'"
    if instructor_id:
        inst_sql += " AND ip.user_id = :instructor_id"
        inst_params["instructor_id"] = str(instructor_id)
    inst_sql += " ORDER BY u.full_name"
    instructors = (await db.execute(text(inst_sql), inst_params)).mappings().all()

    # Fetch available vehicles of requested kind
    veh_sql = """
        SELECT id, reg_number, model
        FROM vehicles
        WHERE is_available = true AND vehicle_kind = :vehicle_kind
    """
    veh_params: dict = {"vehicle_kind": vehicle_kind}
    if vehicle_id:
        veh_sql += " AND id = :vehicle_id"
        veh_params["vehicle_id"] = str(vehicle_id)
    veh_sql += " ORDER BY reg_number"
    vehicles = (await db.execute(text(veh_sql), veh_params)).mappings().all()

    # Fetch active bookings overlapping this IST day
    booked = (
        await db.execute(
            text(
                """
                SELECT instructor_id, vehicle_id, lower(slot) AS start_time, upper(slot) AS end_time
                FROM lessons
                WHERE status IN ('scheduled', 'reassigned')
                  AND slot && tstzrange(:day_start, :day_end, '[)')
                """
            ),
            {"day_start": day_start, "day_end": day_end},
        )
    ).mappings().all()

    slots = []
    cursor = day_start
    while cursor + duration <= day_end:
        slot_start = cursor
        slot_end = cursor + duration

        busy_instructors = {
            str(b["instructor_id"])
            for b in booked
            if b["start_time"] < slot_end and b["end_time"] > slot_start
        }
        busy_vehicles = {
            str(b["vehicle_id"])
            for b in booked
            if b["start_time"] < slot_end and b["end_time"] > slot_start
        }

        free_instructors = [
            {"id": str(i["id"]), "full_name": i["full_name"]}
            for i in instructors
            if str(i["id"]) not in busy_instructors
            and i["shift_start"] <= slot_start.time()
            and i["shift_end"] >= slot_end.time()
        ]
        free_vehicles = [
            {"id": str(v["id"]), "reg_number": v["reg_number"], "model": v["model"]}
            for v in vehicles
            if str(v["id"]) not in busy_vehicles
        ]

        if free_instructors and free_vehicles:
            slots.append(
                {
                    "start_time": slot_start.isoformat(),
                    "end_time": slot_end.isoformat(),
                    "available_instructors": free_instructors,
                    "available_vehicles": free_vehicles,
                }
            )
        cursor += duration

    return {
        "date": slot_date.isoformat(),
        "vehicle_kind": vehicle_kind,
        "woman_instructor": woman_instructor,
        "home_pickup": home_pickup,
        "duration_minutes": int(duration.total_seconds() // 60),
        "total_open_slots": len(slots),
        "slots": slots,
    }


@router.get("/lessons")
async def list_lessons(
    slot_date: date | None = Query(None, alias="date"),
    start_date: date | None = Query(None, description="Inclusive start date (YYYY-MM-DD, IST)"),
    end_date: date | None = Query(None, description="Inclusive end date (YYYY-MM-DD, IST)"),
    instructor_id: UUID | None = Query(None),
    vehicle_id: UUID | None = Query(None),
    learner_id: UUID | None = Query(None),
    status: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    conditions = ["1=1"]
    params: dict = {}

    roles = current_user.get("roles") or []
    if "instructor" in roles and not current_user.get("is_admin") and "owner" not in roles and "office" not in roles:
        own = (
            await db.execute(
                text("SELECT user_id AS id FROM instructor_profiles WHERE user_id = :uid LIMIT 1"),
                {"uid": str(current_user["id"])},
            )
        ).mappings().first()
        if not own:
            raise AppError("NOT_FOUND", "No instructor profile linked to this user", status_code=404)
        own_id = str(own["id"])
        if instructor_id and str(instructor_id) != own_id:
            raise AppError("FORBIDDEN", "Instructors can only view their own schedule", status_code=403)
        conditions.append("l.instructor_id = :instructor_id")
        params["instructor_id"] = own_id
    elif instructor_id:
        conditions.append("l.instructor_id = :instructor_id")
        params["instructor_id"] = str(instructor_id)

    if start_date and end_date:
        if end_date < start_date:
            raise AppError("INVALID_DATE_RANGE", "end_date must be on or after start_date", status_code=422)
        range_start = datetime.combine(start_date, time(0, 0), tzinfo=IST)
        range_end = datetime.combine(end_date + timedelta(days=1), time(0, 0), tzinfo=IST)
        conditions.append("l.slot && tstzrange(:range_start, :range_end, '[)')")
        params["range_start"] = range_start
        params["range_end"] = range_end
    elif start_date:
        range_start = datetime.combine(start_date, time(0, 0), tzinfo=IST)
        conditions.append("upper(l.slot) > :range_start")
        params["range_start"] = range_start
    elif end_date:
        range_end = datetime.combine(end_date + timedelta(days=1), time(0, 0), tzinfo=IST)
        conditions.append("lower(l.slot) < :range_end")
        params["range_end"] = range_end
    elif slot_date:
        day_start = datetime.combine(slot_date, time(0, 0), tzinfo=IST)
        day_end = day_start + timedelta(days=1)
        conditions.append("l.slot && tstzrange(:day_start, :day_end, '[)')")
        params["day_start"] = day_start
        params["day_end"] = day_end
    if vehicle_id:
        conditions.append("l.vehicle_id = :vehicle_id")
        params["vehicle_id"] = str(vehicle_id)
    if learner_id:
        conditions.append("l.learner_id = :learner_id")
        params["learner_id"] = str(learner_id)
    if status:
        conditions.append("l.status = :status")
        params["status"] = status

    where_clause = " AND ".join(conditions)
    rows = (
        await db.execute(
            text(
                f"""
                SELECT
                    l.id, l.enrollment_id, l.learner_id, l.instructor_id, l.vehicle_id,
                    l.vehicle_kind, lower(l.slot) AS start_time, upper(l.slot) AS end_time,
                    l.status, l.home_pickup, l.is_extra_lesson, l.created_at,
                    lu.full_name AS learner_name,
                    iu.full_name AS instructor_name,
                    v.reg_number AS vehicle_reg,
                    v.model AS vehicle_model
                FROM lessons l
                JOIN learner_profiles lp ON lp.user_id = l.learner_id
                JOIN users lu ON lu.id = lp.user_id
                JOIN instructor_profiles ip ON ip.user_id = l.instructor_id
                JOIN users iu ON iu.id = ip.user_id
                JOIN vehicles v ON v.id = l.vehicle_id
                WHERE {where_clause}
                ORDER BY lower(l.slot) ASC
                LIMIT 1000
                """
            ),
            params,
        )
    ).mappings().all()

    return {"items": [_serialize_lesson(dict(r)) for r in rows], "count": len(rows)}


@router.post("/lessons", status_code=201)
async def book_lesson(
    body: LessonCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("owner", "office", "learner")),
):
    roles = set(current_user.get("roles") or ([current_user["role"]] if current_user.get("role") else []))
    is_staff = bool(current_user.get("is_admin")) or bool(roles & {"owner", "office"})
    effective_learner_id = body.learner_id
    if not is_staff:
        if str(body.learner_id) != str(current_user["id"]):
            raise AppError(
                "FORBIDDEN",
                "Learners can only book lessons for their own account",
                status_code=403,
                field="learner_id",
            )
        effective_learner_id = UUID(str(current_user["id"]))

    start_ist = _normalize_ist(body.start_time)
    if body.duration_minutes is not None:
        if body.vehicle_kind == "car" and body.duration_minutes not in (45, 60):
            raise AppError("INVALID_SLOT_DURATION", "Car lessons must be 45 minutes (or 60 minutes for refresher)", status_code=422)
        if body.vehicle_kind == "scooter" and body.duration_minutes != 30:
            raise AppError("INVALID_SLOT_DURATION", "Scooter lessons must be 30 minutes", status_code=422)
        end_ist = start_ist + timedelta(minutes=body.duration_minutes)
    else:
        end_ist = start_ist + DURATION_MAP[body.vehicle_kind]
    _validate_ist_window(start_ist, end_ist)

    # Verify instructor exists, is available, and slot is inside their shift
    inst = (
        await db.execute(
            text(
                """
                SELECT ip.user_id AS id, ip.is_available, ip.shift_start, ip.shift_end
                FROM instructor_profiles ip
                JOIN users u ON u.id = ip.user_id
                WHERE ip.user_id = :id AND u.is_active = true
                """
            ),
            {"id": str(body.instructor_id)},
        )
    ).mappings().first()
    if not inst:
        raise AppError("NOT_FOUND", "Instructor not found", status_code=404)
    if not inst["is_available"]:
        raise AppError("INSTRUCTOR_UNAVAILABLE", "Instructor is currently marked unavailable", status_code=400)
    if not (inst["shift_start"] <= start_ist.time() and inst["shift_end"] >= end_ist.time()):
        raise AppError("OUTSIDE_SHIFT", "Requested slot is outside the instructor's shift hours", status_code=400)

    # Verify vehicle exists, is available, and matches vehicle_kind
    veh = (
        await db.execute(
            text("SELECT id, is_available, vehicle_kind FROM vehicles WHERE id = :id"),
            {"id": str(body.vehicle_id)},
        )
    ).mappings().first()
    if not veh:
        raise AppError("NOT_FOUND", "Vehicle not found", status_code=404)
    if not veh["is_available"]:
        raise AppError("VEHICLE_UNAVAILABLE", "Vehicle is currently marked unavailable", status_code=400)
    if str(veh["vehicle_kind"]) != body.vehicle_kind:
        raise AppError(
            "VEHICLE_KIND_MISMATCH",
            f"Selected vehicle is a {veh['vehicle_kind']}, not a {body.vehicle_kind}",
            status_code=400,
        )

    # Verify enrollment has remaining lessons (unless extra lesson)
    effective_enrollment_id = body.enrollment_id
    if not is_staff and not effective_enrollment_id:
        auto_enr = (
            await db.execute(
                text(
                    """
                    SELECT id, learner_id, lessons_remaining, status
                    FROM enrollments
                    WHERE learner_id = :lid AND status = 'active'
                    ORDER BY enrolled_at DESC
                    LIMIT 1
                    """
                ),
                {"lid": str(effective_learner_id)},
            )
        ).mappings().first()
        if not auto_enr:
            raise AppError(
                "NO_ACTIVE_ENROLLMENT",
                "No active course enrollment yet — contact the office to enroll",
                status_code=409,
                field="enrollment_id",
            )
        effective_enrollment_id = auto_enr["id"]

    if effective_enrollment_id and not body.is_extra_lesson:
        enr = (
            await db.execute(
                text("SELECT id, learner_id, lessons_remaining, status FROM enrollments WHERE id = :id"),
                {"id": str(effective_enrollment_id)},
            )
        ).mappings().first()
        if not enr:
            raise AppError("NOT_FOUND", "Enrollment not found", status_code=404)
        if str(enr["learner_id"]) != str(effective_learner_id):
            raise AppError("ENROLLMENT_MISMATCH", "Enrollment does not belong to this learner", status_code=400)
        if str(enr["status"]) != "active":
            raise AppError("NO_ACTIVE_ENROLLMENT", "Enrollment is not active", status_code=409, field="enrollment_id")
        if enr["lessons_remaining"] <= 0:
            raise AppError("NO_LESSONS_REMAINING", "Enrollment has 0 lessons remaining", status_code=409, field="enrollment_id")

    # Acquire deterministic sorted advisory locks before INSERT so concurrent requests
    # on the same instructor/vehicle/learner never deadlock across the GiST exclusion indexes.
    lock_keys = sorted([
        f"instructor:{body.instructor_id}",
        f"vehicle:{body.vehicle_id}",
        f"learner:{effective_learner_id}",
    ])

    try:
        for lock_key in lock_keys:
            await db.execute(
                text("SELECT pg_advisory_xact_lock(hashtext(:key))"),
                {"key": lock_key},
            )
        # Prevent double-booking the same learner across overlapping active slots
        learner_overlap = (
            await db.execute(
                text(
                    """
                    SELECT id FROM lessons
                    WHERE learner_id = :learner_id
                      AND status IN ('scheduled', 'reassigned')
                      AND slot && tstzrange(:start_time, :end_time, '[)')
                    LIMIT 1
                    """
                ),
                {
                    "learner_id": str(effective_learner_id),
                    "start_time": start_ist,
                    "end_time": end_ist,
                },
            )
        ).first()
        if learner_overlap:
            raise AppError(
                "SLOT_TAKEN",
                "You already have a lesson booked during this time slot",
                status_code=409,
                field="start_time",
            )
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO lessons (
                        enrollment_id, learner_id, instructor_id, vehicle_id,
                        vehicle_kind, slot, home_pickup, is_extra_lesson
                    )
                    VALUES (
                        :enrollment_id, :learner_id, :instructor_id, :vehicle_id,
                        :vehicle_kind, tstzrange(:start_time, :end_time, '[)'), :home_pickup, :is_extra_lesson
                    )
                    RETURNING
                        id, enrollment_id, learner_id, instructor_id, vehicle_id,
                        vehicle_kind, lower(slot) AS start_time, upper(slot) AS end_time,
                        status, home_pickup, is_extra_lesson, created_at
                    """
                ),
                {
                    "enrollment_id": str(effective_enrollment_id) if effective_enrollment_id else None,
                    "learner_id": str(effective_learner_id),
                    "instructor_id": str(body.instructor_id),
                    "vehicle_id": str(body.vehicle_id),
                    "vehicle_kind": body.vehicle_kind,
                    "start_time": start_ist,
                    "end_time": end_ist,
                    "home_pickup": body.home_pickup,
                    "is_extra_lesson": body.is_extra_lesson,
                },
            )
        ).mappings().one()
        extra_charge = None
        if body.is_extra_lesson:
            fee = 450.0
            if effective_enrollment_id:
                course_fee = (
                    await db.execute(
                        text(
                            """
                            SELECT c.extra_lesson_fee
                            FROM enrollments e
                            JOIN courses c ON c.id = e.course_id
                            WHERE e.id = :id
                            """
                        ),
                        {"id": str(effective_enrollment_id)},
                    )
                ).scalar_one_or_none()
                if course_fee is not None:
                    fee = float(course_fee)
            await db.execute(
                text(
                    """
                    INSERT INTO payments (enrollment_id, learner_id, amount, category, mode, reference_no, status)
                    VALUES (:enrollment_id, :learner_id, :amount, 'extra_lesson', 'upi', :ref, 'pending')
                    """
                ),
                {
                    "enrollment_id": str(effective_enrollment_id) if effective_enrollment_id else None,
                    "learner_id": str(effective_learner_id),
                    "amount": fee,
                    "ref": f"EXTRA-{str(row['id'])[:8].upper()}",
                },
            )
            extra_charge = fee

        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        _handle_slot_integrity_error(err)
    except OperationalError as err:
        await db.rollback()
        if "deadlock" in str(err.orig).lower():
            raise AppError(
                "SLOT_TAKEN",
                "Instructor or vehicle is already booked for this time slot",
                status_code=409,
            )
        raise

    result = _serialize_lesson(dict(row))
    if extra_charge is not None:
        result["extra_lesson_charge"] = extra_charge
    return result


@router.patch("/lessons/{lesson_id}/status")
async def update_lesson_status(
    lesson_id: UUID,
    body: LessonStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("owner", "office", "instructor", "learner")),
):
    existing = (
        await db.execute(
            text("SELECT id, learner_id, lower(slot) AS start_time, status FROM lessons WHERE id = :id"),
            {"id": str(lesson_id)},
        )
    ).mappings().first()
    if not existing:
        raise AppError("NOT_FOUND", "Lesson not found", status_code=404)

    roles = set(current_user.get("roles") or ([current_user["role"]] if current_user.get("role") else []))
    is_staff = bool(current_user.get("is_admin")) or bool(roles & {"owner", "office", "instructor"})
    if not is_staff:
        if str(existing["learner_id"]) != str(current_user["id"]):
            raise AppError("FORBIDDEN", "You can only update your own lessons", status_code=403)
        if body.status != "cancelled":
            raise AppError("FORBIDDEN", "Learners can only cancel their own lessons", status_code=403)

    target_status = body.status
    late_cancel_applied = False
    if target_status == "cancelled":
        start_ist = existing["start_time"].astimezone(IST)
        if start_ist - datetime.now(IST) < timedelta(hours=3):
            target_status = "late_cancelled"
            late_cancel_applied = True

    try:
        row = (
            await db.execute(
                text(
                    """
                    UPDATE lessons
                    SET status = :status
                    WHERE id = :id
                    RETURNING
                        id, enrollment_id, learner_id, instructor_id, vehicle_id,
                        vehicle_kind, lower(slot) AS start_time, upper(slot) AS end_time,
                        status, home_pickup, is_extra_lesson, created_at
                    """
                ),
                {"id": str(lesson_id), "status": target_status},
            )
        ).mappings().first()
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        _handle_slot_integrity_error(err)

    result = _serialize_lesson(dict(row))
    result["late_cancel_applied"] = late_cancel_applied
    return result


@router.post("/lessons/{lesson_id}/reassign")
async def reassign_lesson(
    lesson_id: UUID,
    body: LessonReassignRequest,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    existing = (
        await db.execute(
            text(
                """
                SELECT id, instructor_id, vehicle_id, vehicle_kind,
                       lower(slot) AS start_time, upper(slot) AS end_time, status
                FROM lessons
                WHERE id = :id
                """
            ),
            {"id": str(lesson_id)},
        )
    ).mappings().first()

    if not existing:
        raise AppError("NOT_FOUND", "Lesson not found", status_code=404)
    if str(existing["status"]) in ("completed", "cancelled"):
        raise AppError("INVALID_STATE", f"Cannot reassign a {existing['status']} lesson", status_code=400)

    new_instructor_id = str(body.instructor_id) if body.instructor_id else str(existing["instructor_id"])
    new_vehicle_id = str(body.vehicle_id) if body.vehicle_id else str(existing["vehicle_id"])
    vehicle_kind = str(existing["vehicle_kind"])

    if body.start_time:
        start_ist = _normalize_ist(body.start_time)
        end_ist = start_ist + DURATION_MAP[vehicle_kind]
        _validate_ist_window(start_ist, end_ist)
    else:
        start_ist = existing["start_time"].astimezone(IST)
        end_ist = existing["end_time"].astimezone(IST)

    try:
        row = (
            await db.execute(
                text(
                    """
                    UPDATE lessons
                    SET instructor_id = :instructor_id,
                        vehicle_id = :vehicle_id,
                        slot = tstzrange(:start_time, :end_time, '[)'),
                        status = 'reassigned'
                    WHERE id = :id
                    RETURNING
                        id, enrollment_id, learner_id, instructor_id, vehicle_id,
                        vehicle_kind, lower(slot) AS start_time, upper(slot) AS end_time,
                        status, home_pickup, is_extra_lesson, created_at
                    """
                ),
                {
                    "id": str(lesson_id),
                    "instructor_id": new_instructor_id,
                    "vehicle_id": new_vehicle_id,
                    "start_time": start_ist,
                    "end_time": end_ist,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        _handle_slot_integrity_error(err)

    return _serialize_lesson(dict(row))