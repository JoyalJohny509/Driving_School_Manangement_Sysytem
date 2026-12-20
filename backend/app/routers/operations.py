import json
from datetime import date
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError, get_sqlstate
from app.core.security import get_current_user, require_roles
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
    _: dict = Depends(require_roles("owner", "office")),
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
        SELECT lt.id, lt.learner_id, u.full_name AS learner_name, lt.stage,
               lt.ll_number, lt.ll_issued_date, lt.earliest_test_date,
               lt.ll_expiry_date, lt.test_date, lt.test_vehicle_id,
               lt.attempt_count, lt.updated_at
        FROM licence_tracking lt
        JOIN learner_profiles lp ON lp.user_id = lt.learner_id
        JOIN users u ON u.id = lp.user_id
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
    _: dict = Depends(require_roles("owner", "office")),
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


def _to_office_licence_record(row: dict) -> dict:
    stage = str(row["stage"])
    row_id = str(row["id"])
    learner_id = str(row["learner_id"])
    ll_number = row.get("ll_number") or ""
    ll_issued = row.get("ll_issued_date")
    ll_expiry = row.get("ll_expiry_date")
    test_date = row.get("test_date")
    attempt_count = int(row.get("attempt_count") or 0)
    rto_tests = []
    if test_date:
        rto_tests.append(
            {
                "id": f"{row_id}-test",
                "learnerId": learner_id,
                "testDate": test_date.isoformat() if hasattr(test_date, "isoformat") else str(test_date),
                "timeSlot": "09:00",
                "rtoLocation": "RTO Test Track",
                "bookingReference": ll_number or row_id[:8].upper(),
                "attemptNumber": max(1, attempt_count or 1),
                "status": "passed" if stage == "passed" else ("failed" if stage == "failed" else "pending"),
            }
        )
    return {
        "id": row_id,
        "learnerId": learner_id,
        "learnerName": row.get("learner_name") or "Learner",
        "learnerPhone": "",
        "vehiclePreference": "car",
        "licenceNumber": ll_number,
        "issueDate": ll_issued.isoformat() if hasattr(ll_issued, "isoformat") else (str(ll_issued) if ll_issued else ""),
        "expiryDate": ll_expiry.isoformat() if hasattr(ll_expiry, "isoformat") else (str(ll_expiry) if ll_expiry else ""),
        "isPermanent": stage == "passed",
        "documentVerification": "verified" if ll_number else "pending",
        "rtoTests": rto_tests,
    }


@router.patch("/office/licences/{licence_id}")
async def update_office_licence(
    licence_id: UUID,
    body: dict,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    ll_number = body.get("licenceNumber") or None
    issue_date_raw = body.get("issueDate") or None
    issue_date = date.fromisoformat(issue_date_raw) if issue_date_raw else None
    try:
        row = (
            await db.execute(
                text(
                    """
                    UPDATE licence_tracking lt
                    SET ll_number = COALESCE(:ll_number, lt.ll_number),
                        ll_issued_date = COALESCE(:ll_issued_date, lt.ll_issued_date),
                        stage = CASE
                            WHEN COALESCE(:ll_number, lt.ll_number) IS NOT NULL
                                 AND lt.stage IN ('docs_collected', 'll_applied')
                            THEN 'll_issued'::licence_stage
                            ELSE lt.stage
                        END,
                        updated_at = now()
                    FROM learner_profiles lp
                    JOIN users u ON u.id = lp.user_id
                    WHERE lt.id = :id AND lp.user_id = lt.learner_id
                    RETURNING lt.id, lt.learner_id, u.full_name AS learner_name, lt.stage,
                              lt.ll_number, lt.ll_issued_date, lt.earliest_test_date,
                              lt.ll_expiry_date, lt.test_date, lt.test_vehicle_id,
                              lt.attempt_count, lt.updated_at
                    """
                ),
                {"id": str(licence_id), "ll_number": ll_number, "ll_issued_date": issue_date},
            )
        ).mappings().first()
        if not row:
            raise AppError("LICENCE_NOT_FOUND", "Licence record not found.", status_code=404)
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        orig = str(err.orig).split("\n")[0]
        raise AppError("INVALID_LICENCE_UPDATE", orig, status_code=422)
    return _to_office_licence_record(dict(row))


@router.post("/office/licences/{licence_id}/rto-tests", status_code=201)
async def book_office_rto_test(
    licence_id: UUID,
    body: dict,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    test_date_raw = body.get("testDate")
    if not test_date_raw:
        raise AppError("MISSING_TEST_DATE", "Test date is required.", status_code=422)
    test_date = date.fromisoformat(str(test_date_raw))
    try:
        row = (
            await db.execute(
                text(
                    """
                    UPDATE licence_tracking lt
                    SET test_date = :test_date,
                        stage = 'test_booked'::licence_stage,
                        attempt_count = lt.attempt_count + 1,
                        updated_at = now()
                    WHERE lt.id = :id
                    RETURNING lt.id, lt.learner_id, lt.stage, lt.ll_number,
                              lt.test_date, lt.attempt_count
                    """
                ),
                {"id": str(licence_id), "test_date": test_date},
            )
        ).mappings().first()
        if not row:
            raise AppError("LICENCE_NOT_FOUND", "Licence record not found.", status_code=404)
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        orig = str(err.orig).split("\n")[0]
        lower_orig = orig.lower()
        if "30" in lower_orig or "earliest_test_date" in lower_orig:
            raise AppError("LL_WAITING_RULE_VIOLATION", orig, status_code=422)
        if "expir" in lower_orig or "6-month" in lower_orig:
            raise AppError("LL_EXPIRED", orig, status_code=422)
        raise AppError("INVALID_RTO_BOOKING", orig, status_code=422)
    return {
        "id": f"{row['id']}-test",
        "learnerId": str(row["learner_id"]),
        "testDate": row["test_date"].isoformat(),
        "timeSlot": body.get("timeSlot") or "09:00",
        "rtoLocation": body.get("rtoLocation") or "RTO Test Track",
        "bookingReference": body.get("bookingReference") or row["ll_number"] or str(row["id"])[:8].upper(),
        "attemptNumber": max(1, int(row["attempt_count"] or 1)),
        "status": "pending",
        "remarks": body.get("remarks") or None,
    }


@router.patch("/office/licences/{licence_id}/rto-tests/{test_id}")
async def update_office_rto_test_status(
    licence_id: UUID,
    test_id: str,
    body: dict,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    del test_id
    raw_status = str(body.get("status") or "pending")
    if raw_status == "passed":
        next_stage = "passed"
    elif raw_status == "failed":
        next_stage = "failed"
    else:
        next_stage = "test_booked"
    row = (
        await db.execute(
            text(
                """
                UPDATE licence_tracking lt
                SET stage = CAST(:stage AS licence_stage),
                    updated_at = now()
                FROM learner_profiles lp
                JOIN users u ON u.id = lp.user_id
                WHERE lt.id = :id AND lp.user_id = lt.learner_id
                RETURNING lt.id, lt.learner_id, u.full_name AS learner_name, lt.stage,
                          lt.ll_number, lt.ll_issued_date, lt.earliest_test_date,
                          lt.ll_expiry_date, lt.test_date, lt.test_vehicle_id,
                          lt.attempt_count, lt.updated_at
                """
            ),
            {"id": str(licence_id), "stage": next_stage},
        )
    ).mappings().first()
    if not row:
        raise AppError("LICENCE_NOT_FOUND", "Licence record not found.", status_code=404)
    await db.commit()
    return _to_office_licence_record(dict(row))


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
    _: dict = Depends(require_roles("owner", "office", "instructor")),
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
        return _serialize_note(dict(row))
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
    _: dict = Depends(require_roles("owner", "office", "instructor")),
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


# ---------------------------------------------------------------------------
# Practice Tests & LL Test Readiness (80%+ threshold)
# ---------------------------------------------------------------------------

class PracticeTestSubmit(BaseModel):
    learner_id: UUID
    answers: dict[str, int]  # question_id -> selected_option_index


@router.get("/practice-tests/questions")
async def list_practice_questions(
    category: str | None = Query(None),
    limit: int = Query(40, ge=1, le=100),
    include_answers: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    sql = "SELECT id, question_text, options, correct_option_index, category, image_url FROM test_questions"
    params: dict = {"limit": limit}
    if category:
        sql += " WHERE category = :category"
        params["category"] = category
    sql += " ORDER BY category ASC, id ASC LIMIT :limit"

    rows = (await db.execute(text(sql), params)).mappings().all()
    items = []
    for r in rows:
        item = {
            "id": str(r["id"]),
            "question_text": r["question_text"],
            "options": r["options"],
            "category": r["category"],
            "image_url": r["image_url"],
        }
        if include_answers:
            item["correct_option_index"] = r["correct_option_index"]
        items.append(item)
    return {"count": len(items), "items": items}


@router.get("/practice-tests/attempts")
async def list_practice_attempts(
    learner_id: UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    roles = set(current_user.get("roles") or ([current_user["role"]] if current_user.get("role") else []))
    is_staff = bool(current_user.get("is_admin")) or bool(roles & {"owner", "office", "instructor"})
    effective_learner_id = learner_id if is_staff else UUID(str(current_user["id"]))

    sql = """
        SELECT ta.id, ta.learner_id, u.full_name AS learner_name,
               ta.score, ta.total_questions, ta.passed_readiness, ta.attempted_at
        FROM test_attempts ta
        JOIN learner_profiles lp ON lp.user_id = ta.learner_id
        JOIN users u ON u.id = lp.user_id
    """
    params: dict = {}
    if effective_learner_id:
        sql += " WHERE ta.learner_id = :learner_id"
        params["learner_id"] = str(effective_learner_id)
    sql += " ORDER BY ta.attempted_at DESC LIMIT 100"

    rows = (await db.execute(text(sql), params)).mappings().all()
    return {
        "count": len(rows),
        "items": [
            {
                "id": str(r["id"]),
                "learner_id": str(r["learner_id"]),
                "learner_name": r["learner_name"],
                "score": r["score"],
                "total_questions": r["total_questions"],
                "score_percent": round(100.0 * r["score"] / r["total_questions"], 1),
                "passed_readiness": bool(r["passed_readiness"]),
                "attempted_at": r["attempted_at"].isoformat(),
            }
            for r in rows
        ],
    }


@router.post("/practice-tests/submit", status_code=201)
async def submit_practice_test(
    body: PracticeTestSubmit,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    roles = set(current_user.get("roles") or ([current_user["role"]] if current_user.get("role") else []))
    is_staff = bool(current_user.get("is_admin")) or bool(roles & {"owner", "office", "instructor"})
    target_learner_id = body.learner_id if is_staff else UUID(str(current_user["id"]))

    if not body.answers:
        raise AppError("EMPTY_SUBMISSION", "Submit at least one answer", status_code=422)

    q_rows = (
        await db.execute(
            text("SELECT id, correct_option_index FROM test_questions WHERE id = ANY(CAST(:ids AS uuid[]))"),
            {"ids": list(body.answers.keys())},
        )
    ).mappings().all()
    if not q_rows:
        raise AppError("NOT_FOUND", "No matching questions found", status_code=404)

    score = sum(
        1 for q in q_rows if body.answers.get(str(q["id"])) == int(q["correct_option_index"])
    )
    total = len(q_rows)
    pct = round(100.0 * score / total, 1)
    passed_readiness = pct >= 80.0

    try:
        attempt = (
            await db.execute(
                text(
                    """
                    INSERT INTO test_attempts (learner_id, score, total_questions, passed_readiness)
                    VALUES (:learner_id, :score, :total, :passed)
                    RETURNING id, learner_id, score, total_questions, passed_readiness, attempted_at
                    """
                ),
                {
                    "learner_id": str(target_learner_id),
                    "score": score,
                    "total": total,
                    "passed": passed_readiness,
                },
            )
        ).mappings().one()
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise AppError("NOT_FOUND", "Learner not found", status_code=404)

    return {
        "id": str(attempt["id"]),
        "learner_id": str(attempt["learner_id"]),
        "score": attempt["score"],
        "total_questions": attempt["total_questions"],
        "score_percent": pct,
        "passed_readiness": bool(attempt["passed_readiness"]),
        "attempted_at": attempt["attempted_at"].isoformat(),
    }


@router.get("/practice-tests/readiness")
async def list_ll_test_readiness(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office", "instructor")),
):
    rows = (
        await db.execute(
            text(
                """
                SELECT DISTINCT ON (lp.user_id)
                    lp.user_id AS learner_id,
                    u.full_name,
                    u.phone,
                    ta.score,
                    ta.total_questions,
                    ROUND(100.0 * ta.score / ta.total_questions, 1) AS best_percent,
                    ta.passed_readiness,
                    ta.attempted_at
                FROM test_attempts ta
                JOIN learner_profiles lp ON lp.user_id = ta.learner_id
                JOIN users u ON u.id = lp.user_id
                WHERE ta.passed_readiness = true
                ORDER BY lp.user_id, (100.0 * ta.score / ta.total_questions) DESC, ta.attempted_at DESC
                """
            )
        )
    ).mappings().all()

    return {
        "count": len(rows),
        "ready_for_ll_test": [
            {
                "learner_id": str(r["learner_id"]),
                "full_name": r["full_name"],
                "phone": r["phone"],
                "score": r["score"],
                "total_questions": r["total_questions"],
                "score_percent": float(r["best_percent"]),
                "attempted_at": r["attempted_at"].isoformat(),
            }
            for r in rows
        ],
    }


# ---------------------------------------------------------------------------
# Notifications Feed (read + mark read)
# ---------------------------------------------------------------------------

@router.get("/notifications")
async def list_notifications(
    unread_only: bool = Query(False),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    sql = """
        SELECT id, user_id, type, message, channel, read_at, created_at
        FROM notifications
        WHERE user_id = :user_id
    """
    params: dict = {"user_id": str(current_user["id"]), "limit": limit}
    if unread_only:
        sql += " AND read_at IS NULL"
    sql += " ORDER BY created_at DESC LIMIT :limit"

    rows = (await db.execute(text(sql), params)).mappings().all()
    unread_count = (
        await db.execute(
            text("SELECT COUNT(*) FROM notifications WHERE user_id = :user_id AND read_at IS NULL"),
            {"user_id": str(current_user["id"])},
        )
    ).scalar_one()

    return {
        "count": len(rows),
        "unread_count": int(unread_count),
        "items": [
            {
                "id": str(r["id"]),
                "user_id": str(r["user_id"]),
                "type": r["type"],
                "message": r["message"],
                "channel": r["channel"],
                "is_read": r["read_at"] is not None,
                "read_at": r["read_at"].isoformat() if r["read_at"] else None,
                "created_at": r["created_at"].isoformat(),
            }
            for r in rows
        ],
    }


@router.patch("/notifications/{notification_id}/read")
async def mark_notification_read(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    row = (
        await db.execute(
            text(
                """
                UPDATE notifications
                SET read_at = COALESCE(read_at, now())
                WHERE id = :id AND user_id = :user_id
                RETURNING id, user_id, type, message, channel, read_at, created_at
                """
            ),
            {"id": str(notification_id), "user_id": str(current_user["id"])},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Notification not found", status_code=404)

    await db.commit()
    return {
        "id": str(row["id"]),
        "user_id": str(row["user_id"]),
        "type": row["type"],
        "message": row["message"],
        "channel": row["channel"],
        "is_read": True,
        "read_at": row["read_at"].isoformat() if row["read_at"] else None,
        "created_at": row["created_at"].isoformat(),
    }