import re
from uuid import UUID
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError, get_sqlstate
from app.core.security import require_roles
from app.routers.auth import generate_progress_code
from app.schemas.leads import LeadConvertRequest, LeadCreate, LeadUpdate

router = APIRouter(prefix="/leads", tags=["Leads"])


def _clean_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    return digits or (raw or "").strip()


@router.post("", status_code=201)
async def create_lead(
    body: LeadCreate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("office", "owner")),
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
    _: dict = Depends(require_roles("office", "owner")),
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
            FROM leads {where} ORDER BY created_at DESC LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    total = await db.execute(text(f"SELECT COUNT(*) FROM leads {where}"), params)
    return {"items": [dict(r) for r in rows.mappings().all()], "total": total.scalar_one(), "limit": limit, "offset": offset}


@router.patch("/{lead_id}")
async def update_lead(
    lead_id: UUID,
    body: LeadUpdate,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("office", "owner")),
):
    updates = body.model_dump(exclude_none=True)
    if not updates:
        raise AppError("EMPTY_UPDATE", "No fields provided to update", status_code=400)
    set_clause = ", ".join(f"{k} = :{k}" for k in updates)
    updates["lead_id"] = str(lead_id)
    result = await db.execute(text(f"UPDATE leads SET {set_clause} WHERE id = :lead_id RETURNING *"), updates)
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
    current_user: dict = Depends(require_roles("office", "owner")),
):
    lead = (await db.execute(text("SELECT * FROM leads WHERE id = :id"), {"id": str(lead_id)})).mappings().first()
    if not lead:
        raise AppError("NOT_FOUND", "Lead not found", status_code=404)
    if lead["stage"] == "converted":
        raise AppError("ALREADY_CONVERTED", "Lead is already converted", status_code=409)

    course = (await db.execute(text("SELECT id, total_lessons FROM courses WHERE id = :cid AND is_active = true"), {"cid": str(body.course_id)})).mappings().first()
    if not course:
        raise AppError("NOT_FOUND", "Active course not found", status_code=404)

    phone = _clean_phone(lead["phone"])
    try:
        existing_user = (await db.execute(text("SELECT id, full_name, phone, created_at FROM users WHERE phone = :phone LIMIT 1"), {"phone": phone})).mappings().first()
        if existing_user:
            user_id, user_created_at, full_name = str(existing_user["id"]), existing_user["created_at"], existing_user["full_name"]
        else:
            new_user = (
                await db.execute(
                    text("INSERT INTO users (full_name, phone, email, password_hash, is_active) VALUES (:full_name, :phone, NULL, NULL, TRUE) RETURNING id, full_name, phone, created_at"),
                    {"full_name": lead["full_name"], "phone": phone},
                )
            ).mappings().one()
            user_id, user_created_at, full_name = str(new_user["id"]), new_user["created_at"], new_user["full_name"]

        learner_role_id = (await db.execute(text("SELECT id FROM roles WHERE name = 'learner' LIMIT 1"))).scalar_one()
        await db.execute(
            text("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (:user_id, :role_id, :assigned_by) ON CONFLICT (user_id, role_id) DO NOTHING"),
            {"user_id": user_id, "role_id": learner_role_id, "assigned_by": str(current_user["id"])},
        )

        existing_lp = (await db.execute(text("SELECT user_id FROM learner_profiles WHERE user_id = :uid LIMIT 1"), {"uid": user_id})).first()
        if existing_lp:
            lp_row = (
                await db.execute(
                    text(
                        """
                        UPDATE learner_profiles
                        SET lead_id = COALESCE(lead_id, :lead_id),
                            address = COALESCE(:address, address),
                            dob = COALESCE(:dob, dob),
                            gender = COALESCE(:gender, gender),
                            progress_code = COALESCE(progress_code, :pcode)
                        WHERE user_id = :uid
                        RETURNING user_id, address, dob, gender, docs_complete, progress_code
                        """
                    ),
                    {"uid": user_id, "lead_id": str(lead_id), "address": lead["pickup_address"], "dob": body.dob, "gender": body.gender, "pcode": generate_progress_code()},
                )
            ).mappings().one()
        else:
            lp_row = (
                await db.execute(
                    text(
                        """
                        INSERT INTO learner_profiles (user_id, lead_id, address, dob, gender, progress_code, share_version)
                        VALUES (:uid, :lead_id, :address, :dob, :gender, :pcode, 1)
                        RETURNING user_id, address, dob, gender, docs_complete, progress_code
                        """
                    ),
                    {"uid": user_id, "lead_id": str(lead_id), "address": lead["pickup_address"], "dob": body.dob, "gender": body.gender, "pcode": generate_progress_code()},
                )
            ).mappings().one()

        learner = {
            "id": str(lp_row["user_id"]),
            "full_name": full_name,
            "phone": phone,
            "address": lp_row["address"],
            "dob": lp_row["dob"],
            "gender": lp_row["gender"],
            "docs_complete": lp_row["docs_complete"],
            "progress_code": lp_row["progress_code"],
            "created_at": user_created_at,
        }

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
                    {"learner_id": user_id, "course_id": str(course["id"]), "total_lessons": course["total_lessons"], "lessons_remaining": course["total_lessons"]},
                )
            ).mappings().one()
        )
        await db.execute(text("UPDATE leads SET stage = 'converted', converted_learner_id = :learner_id WHERE id = :id"), {"learner_id": user_id, "id": str(lead_id)})
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        if get_sqlstate(err) == "23505":
            raise AppError("PHONE_ALREADY_EXISTS", "A user with this phone number already exists", status_code=409, field="phone")
        raise AppError("CONFLICT", "Could not convert lead due to a database constraint", status_code=409)

    return {"learner": learner, "enrollment": enrollment}
