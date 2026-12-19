import json
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import get_current_user, require_role
from app.schemas.operations import FineCreate, LessonNoteCreate, LicenceTrackingUpsert

router = APIRouter(tags=["Operations (Fines, Licence, Notes)"])
IST = ZoneInfo("Asia/Kolkata")


def _serialize_fine(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "vehicle_id": str(row["vehicle_id"]),
        "reg_number": row.get("reg_number"),
        "fine_time": row["fine_time"].astimezone(IST).isoformat(),
        "amount": float(row["amount"]),
        "reason": row["reason"],
        "matched_lesson_id": str(row["matched_lesson_id"]) if row["matched_lesson_id"] else None,
        "created_at": row["created_at"].isoformat(),
    }


def _serialize_licence(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "learner_id": str(row["learner_id"]),
        "learner_name": row.get("learner_name"),
        "stage": str(row["stage"]),
        "ll_number": row["ll_number"],
        "ll_issued_date": row["ll_issued_date"].isoformat() if row["ll_issued_date"] else None,
        "earliest_test_date": row["earliest_test_date"].isoformat() if row["earliest_test_date"] else None,
        "ll_expiry_date": row["ll_expiry_date"].isoformat() if row["ll_expiry_date"] else None,
        "test_date": row["test_date"].isoformat() if row["test_date"] else None,
        "test_vehicle_id": str(row["test_vehicle_id"]) if row["test_vehicle_id"] else None,
        "attempt_count": row["attempt_count"],
        "updated_at": row["updated_at"].isoformat(),
    }


def _serialize_note(row: dict) -> dict:
    return {
        "id": str(row["id"]),
        "lesson_id": str(row["lesson_id"]),
        "instructor_id": str(row["instructor_id"]),
        "learner_id": str(row["learner_id"]),
        "client_id": str(row["client_id"]),
        "skills_practised": row["skills_practised"],
        "rating": row["rating"],
        "notes": row["notes"],
        "created_at": row["created_at"].isoformat(),
    }


# ---------------------------------------------------------------------------
# Traffic Fines (with automatic lesson matching by vehicle + timestamp)
# ---------------------------------------------------------------------------

@router.get("/fines")
async def list_fines(
    vehicle_id: UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    sql = """
        SELECT f.id, f.vehicle_id, v.reg_number, f.fine_time, f.amount,
               f.reason, f.matched_lesson_id, f.created_at
        FROM fines f
        JOIN vehicles v ON v.id = f.vehicle_id
    """
    params: dict = {}
    if vehicle_id:
        sql += " WHERE f.vehicle_id = :vehicle_id"
        params["vehicle_id"] = str(vehicle_id)
    sql += " ORDER BY f.fine_time DESC LIMIT 200"

    rows = (await db.execute(text(sql), params)).mappings().all()
    return {"count": len(rows), "items": [_serialize_fine(dict(r)) for r in rows]}


@router.post("/fines", status_code=201)
async def create_fine(
    body: FineCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    fine_time_ist = body.fine_time.replace(tzinfo=IST) if body.fine_time.tzinfo is None else body.fine_time.astimezone(IST)

    # Auto-match to any non-cancelled lesson on this vehicle covering fine_time
    matched = (
        await db.execute(
            text(
                """
                SELECT id FROM lessons
                WHERE vehicle_id = :vehicle_id
                  AND status != 'cancelled'
                  AND slot @> CAST(:fine_time AS timestamptz)
                LIMIT 1
                """
            ),
            {"vehicle_id": str(body.vehicle_id), "fine_time": fine_time_ist},
        )
    ).mappings().first()

    try:
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO fines (vehicle_id, fine_time, amount, reason, matched_lesson_id)
                    VALUES (:vehicle_id, :fine_time, :amount, :reason, :matched_lesson_id)
                    RETURNING id, vehicle_id, fine_time, amount, reason, matched_lesson_id, created_at
                    """
                ),
                {
                    "vehicle_id": str(body.vehicle_id),
                    "fine_time": fine_time_ist,
                    "amount": body.amount,
                    "reason": body.reason.strip(),
                    "matched_lesson_id": str(matched["id"]) if matched else None,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("NOT_FOUND", "Vehicle not found", status_code=404)

    return _serialize_fine(dict(row))


# ---------------------------------------------------------------------------
# Licence Tracking (LL -> 30-day wait -> DL test)
# ---------------------------------------------------------------------------

@router.get("/licence-tracking")
async def list_licence_tracking(
    stage: Literal[
        "docs_collected", "ll_applied", "ll_issued", "waiting_30_days", "test_booked", "passed", "failed"
    ] | None = Query(None),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    sql = """
        SELECT lt.id, lt.learner_id, lr.full_name AS learner_name, lt.stage,
               lt.ll_number, lt.ll_issued_date, lt.earliest_test_date,
               lt.ll_expiry_date, lt.test_date, lt.test_vehicle_id,
               lt.attempt_count, lt.updated_at
        FROM licence_tracking lt
        JOIN learners lr ON lr.id = lt.learner_id
    """
    params: dict = {}
    if stage:
        sql += " WHERE lt.stage = :stage"
        params["stage"] = stage
    sql += " ORDER BY lt.updated_at DESC LIMIT 200"

    rows = (await db.execute(text(sql), params)).mappings().all()
    return {"count": len(rows), "items": [_serialize_licence(dict(r)) for r in rows]}


@router.put("/learners/{learner_id}/licence")
async def upsert_licence_tracking(
    learner_id: UUID,
    body: LicenceTrackingUpsert,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    try:
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO licence_tracking (
                        learner_id, stage, ll_number, ll_issued_date, test_date, test_vehicle_id, attempt_count
                    )
                    VALUES (
                        :learner_id, :stage, :ll_number, :ll_issued_date, :test_date, :test_vehicle_id, :attempt_count
                    )
                    ON CONFLICT (learner_id) DO UPDATE SET
                        stage = EXCLUDED.stage,
                        ll_number = COALESCE(EXCLUDED.ll_number, licence_tracking.ll_number),
                        ll_issued_date = COALESCE(EXCLUDED.ll_issued_date, licence_tracking.ll_issued_date),
                        test_date = COALESCE(EXCLUDED.test_date, licence_tracking.test_date),
                        test_vehicle_id = COALESCE(EXCLUDED.test_vehicle_id, licence_tracking.test_vehicle_id),
                        attempt_count = EXCLUDED.attempt_count,
                        updated_at = now()
                    RETURNING id, learner_id, stage, ll_number, ll_issued_date,
                              earliest_test_date, ll_expiry_date, test_date,
                              test_vehicle_id, attempt_count, updated_at
                    """
                ),
                {
                    "learner_id": str(learner_id),
                    "stage": body.stage,
                    "ll_number": body.ll_number,
                    "ll_issued_date": body.ll_issued_date,
                    "test_date": body.test_date,
                    "test_vehicle_id": str(body.test_vehicle_id) if body.test_vehicle_id else None,
                    "attempt_count": body.attempt_count,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        orig = str(err.orig).split("\n")[0]
        lower_orig = orig.lower()
        if "30" in lower_orig or "earliest_test_date" in lower_orig:
            raise AppError("LL_WAITING_RULE_VIOLATION", orig, status_code=422)
        if "expir" in lower_orig or "6-month" in lower_orig:
            raise AppError("LL_EXPIRED", orig, status_code=422)
        raise AppError("INVALID_LICENCE_UPDATE", orig, status_code=422)

    return _serialize_licence(dict(row))


# ---------------------------------------------------------------------------
# Lesson Notes (idempotent via client_id)
# ---------------------------------------------------------------------------

@router.get("/lessons/{lesson_id}/notes")
async def get_lesson_note(
    lesson_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    row = (
        await db.execute(
            text(
                """
                SELECT id, lesson_id, instructor_id, learner_id, client_id,
                       skills_practised, rating, notes, created_at
                FROM lesson_notes
                WHERE lesson_id = :lesson_id
                """
            ),
            {"lesson_id": str(lesson_id)},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "No note recorded for this lesson", status_code=404)

    return _serialize_note(dict(row))


@router.post("/lessons/{lesson_id}/notes", status_code=201)
async def create_lesson_note(
    lesson_id: UUID,
    body: LessonNoteCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office", "instructor")),
):
    lesson = (
        await db.execute(
            text("SELECT id, instructor_id, learner_id FROM lessons WHERE id = :id"),
            {"id": str(lesson_id)},
        )
    ).mappings().first()
    if not lesson:
        raise AppError("NOT_FOUND", "Lesson not found", status_code=404)

    try:
        row = (
            await db.execute(
                text(
                    """
                    INSERT INTO lesson_notes (
                        lesson_id, instructor_id, learner_id, client_id, skills_practised, rating, notes
                    )
                    VALUES (
                        :lesson_id, :instructor_id, :learner_id, :client_id,
                        CAST(:skills_practised AS jsonb), :rating, :notes
                    )
                    RETURNING id, lesson_id, instructor_id, learner_id, client_id,
                              skills_practised, rating, notes, created_at
                    """
                ),
                {
                    "lesson_id": str(lesson_id),
                    "instructor_id": str(lesson["instructor_id"]),
                    "learner_id": str(lesson["learner_id"]),
                    "client_id": str(body.client_id),
                    "skills_practised": json.dumps(body.skills_practised),
                    "rating": body.rating,
                    "notes": body.notes,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError:
        await db.rollback()
        existing = (
            await db.execute(
                text(
                    """
                    SELECT id, lesson_id, instructor_id, learner_id, client_id,
                           skills_practised, rating, notes, created_at
                    FROM lesson_notes
                    WHERE client_id = :client_id
                    """
                ),
                {"client_id": str(body.client_id)},
            )
        ).mappings().first()
        if existing:
            return JSONResponse(status_code=200, content=_serialize_note(dict(existing)))
        raise AppError("DUPLICATE_RESOURCE", "A note already exists for this lesson", status_code=409)


@router.put("/lessons/{lesson_id}/notes")
async def upsert_lesson_note(
    lesson_id: UUID,
    body: LessonNoteCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office", "instructor")),
):
    lesson = (
        await db.execute(
            text("SELECT id, instructor_id, learner_id FROM lessons WHERE id = :id"),
            {"id": str(lesson_id)},
        )
    ).mappings().first()
    if not lesson:
        raise AppError("NOT_FOUND", "Lesson not found", status_code=404)

    row = (
        await db.execute(
            text(
                """
                INSERT INTO lesson_notes (
                    lesson_id, instructor_id, learner_id, client_id, skills_practised, rating, notes
                )
                VALUES (
                    :lesson_id, :instructor_id, :learner_id, :client_id,
                    CAST(:skills_practised AS jsonb), :rating, :notes
                )
                ON CONFLICT (lesson_id) DO UPDATE SET
                    skills_practised = EXCLUDED.skills_practised,
                    rating = EXCLUDED.rating,
                    notes = EXCLUDED.notes
                RETURNING id, lesson_id, instructor_id, learner_id, client_id,
                          skills_practised, rating, notes, created_at
                """
            ),
            {
                "lesson_id": str(lesson_id),
                "instructor_id": str(lesson["instructor_id"]),
                "learner_id": str(lesson["learner_id"]),
                "client_id": str(body.client_id),
                "skills_practised": json.dumps(body.skills_practised),
                "rating": body.rating,
                "notes": body.notes,
            },
        )
    ).mappings().one()
    await db.commit()
    return _serialize_note(dict(row))

    return _serialize_note(dict(row))