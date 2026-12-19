from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import require_role
from app.schemas.leads import LeadConvertRequest, LeadCreate, LeadUpdate

router = APIRouter(prefix="/leads", tags=["Leads"])


@router.post("", status_code=201)
async def create_lead(
    body: LeadCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("office", "owner")),
):
    result = await db.execute(
        text(
            """
            INSERT INTO leads (full_name, phone, source, vehicle_wanted, has_ll, pickup_address, follow_up_at, notes, stage)
            VALUES (:full_name, :phone, :source, :vehicle_wanted, :has_ll, :pickup_address, :follow_up_at, :notes, 'new')
            RETURNING id, full_name, phone, source, vehicle_wanted, has_ll, pickup_address, stage, follow_up_at, notes, created_at
            """
        ),
        body.model_dump(),
    )
    await db.commit()
    return dict(result.mappings().one())


@router.get("")
async def list_leads(
    stage: str | None = Query(default=None),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("office", "owner")),
):
    where = "WHERE stage = :stage" if stage else ""
    params = {"limit": limit, "offset": offset}
    if stage:
        params["stage"] = stage

    rows = await db.execute(
        text(
            f"""
            SELECT id, full_name, phone, source, vehicle_wanted, has_ll, pickup_address,
                   stage, follow_up_at, notes, converted_learner_id, created_at
            FROM leads {where}
            ORDER BY created_at DESC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    total = await db.execute(text(f"SELECT COUNT(*) FROM leads {where}"), params)
    return {
        "items": [dict(r) for r in rows.mappings().all()],
        "total": total.scalar_one(),
        "limit": limit,
        "offset": offset,
    }


@router.patch("/{lead_id}")
async def update_lead(
    lead_id: UUID,
    body: LeadUpdate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("office", "owner")),
):
    updates = body.model_dump(exclude_none=True)
    if not updates:
        raise AppError("EMPTY_UPDATE", "No fields provided to update", status_code=400)

    set_clause = ", ".join(f"{k} = :{k}" for k in updates)
    updates["lead_id"] = str(lead_id)

    result = await db.execute(
        text(f"UPDATE leads SET {set_clause} WHERE id = :lead_id RETURNING *"),
        updates,
    )
    row = result.mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Lead not found", status_code=404)
    await db.commit()
    return dict(row)


@router.post("/{lead_id}/convert", status_code=201)
async def convert_lead(
    lead_id: UUID,
    body: LeadConvertRequest,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("office", "owner")),
):
    lead = (
        await db.execute(text("SELECT * FROM leads WHERE id = :id"), {"id": str(lead_id)})
    ).mappings().first()
    if not lead:
        raise AppError("NOT_FOUND", "Lead not found", status_code=404)
    if lead["stage"] == "converted":
        raise AppError("ALREADY_CONVERTED", "Lead is already converted", status_code=409)

    course = (
        await db.execute(
            text("SELECT id, total_lessons FROM courses WHERE id = :cid AND is_active = true"),
            {"cid": str(body.course_id)},
        )
    ).mappings().first()
    if not course:
        raise AppError("NOT_FOUND", "Active course not found", status_code=404)

    # Single transaction: create learner -> create enrollment -> update lead
    learner = dict(
        (
            await db.execute(
                text(
                    """
                    INSERT INTO learners (lead_id, full_name, phone, address, dob, gender)
                    VALUES (:lead_id, :full_name, :phone, :address, :dob, :gender)
                    RETURNING id, full_name, phone, address, dob, gender, docs_complete, created_at
                    """
                ),
                {
                    "lead_id": str(lead_id),
                    "full_name": lead["full_name"],
                    "phone": lead["phone"],
                    "address": lead["pickup_address"],
                    "dob": body.dob,
                    "gender": body.gender,
                },
            )
        ).mappings().one()
    )

    enrollment = dict(
        (
            await db.execute(
                text(
                    """
                    INSERT INTO enrollments (learner_id, course_id, total_lessons, lessons_remaining, status)
                    VALUES (:learner_id, :course_id, :total_lessons, :lessons_remaining, 'active')
                    RETURNING id, learner_id, course_id, total_lessons, lessons_remaining, status, enrolled_at
                    """
                ),
                {
                    "learner_id": str(learner["id"]),
                    "course_id": str(course["id"]),
                    "total_lessons": course["total_lessons"],
                    "lessons_remaining": course["total_lessons"],
                },
            )
        ).mappings().one()
    )

    await db.execute(
        text("UPDATE leads SET stage = 'converted', converted_learner_id = :learner_id WHERE id = :id"),
        {"learner_id": str(learner["id"]), "id": str(lead_id)},
    )
    await db.commit()

    return {"learner": learner, "enrollment": enrollment}