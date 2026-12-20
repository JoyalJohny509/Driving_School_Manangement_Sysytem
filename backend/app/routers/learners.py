from datetime import date
from uuid import UUID
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError, get_sqlstate
from app.core.security import get_current_user, require_roles
from app.services.pdf import render_enrollment_pdf
from app.services.storage import save_upload

router = APIRouter(prefix="/learners", tags=["Learners & Documents"])


class LearnerSelfUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    phone: str | None = Field(default=None, pattern=r"^[6-9]\d{9}$")
    email: str | None = Field(default=None, max_length=160)
    address: str | None = Field(default=None, max_length=255)
    dob: date | None = None
    guardian_name: str | None = Field(default=None, max_length=100)
    guardian_phone: str | None = Field(default=None, max_length=20)

ALLOWED_DOC_TYPES = {"id_proof", "address_proof", "photo", "signature"}
REQUIRED_DOCS = {"id_proof", "address_proof", "photo", "signature"}


@router.get("")
async def search_learners(
    q: str | None = Query(default=None, description="Search by full name or phone"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("office", "owner", "instructor")),
):
    where = "WHERE u.full_name ILIKE :q OR u.phone ILIKE :q" if q else ""
    params = {"limit": limit, "offset": offset}
    if q:
        params["q"] = f"%{q}%"

    rows = await db.execute(
        text(
            f"""
            SELECT lp.user_id AS id, u.full_name, u.phone, u.email,
                   lp.address, lp.dob, lp.gender, lp.docs_complete,
                   lp.guardian_name, lp.guardian_phone, lp.progress_code, lp.share_version,
                   u.created_at
            FROM learner_profiles lp
            JOIN users u ON u.id = lp.user_id
            {where}
            ORDER BY u.created_at DESC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    total = await db.execute(text(f"SELECT COUNT(*) FROM learner_profiles lp JOIN users u ON u.id = lp.user_id {where}"), params)
    return {"items": [dict(r) for r in rows.mappings().all()], "total": total.scalar_one(), "limit": limit, "offset": offset}


@router.get("/me")
async def get_my_learner_profile(
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    uid = str(current_user["id"])
    row = (
        await db.execute(
            text(
                """
                SELECT lp.user_id AS id, lp.user_id, lp.lead_id,
                       u.full_name, u.phone, u.email,
                       lp.address, lp.dob, lp.gender, lp.docs_complete,
                       lp.guardian_name, lp.guardian_phone, lp.progress_code, lp.share_version,
                       u.created_at
                FROM learner_profiles lp
                JOIN users u ON u.id = lp.user_id
                WHERE lp.user_id = :uid
                """
            ),
            {"uid": uid},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "No learner profile linked to this account", status_code=404)
    return dict(row)


@router.patch("/me")
async def update_my_learner_profile(
    body: LearnerSelfUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    uid = str(current_user["id"])
    exists = (
        await db.execute(
            text("SELECT user_id FROM learner_profiles WHERE user_id = :uid"),
            {"uid": uid},
        )
    ).first()
    if not exists:
        raise AppError("NOT_FOUND", "No learner profile linked to this account", status_code=404)

    user_updates: dict = {}
    if body.full_name is not None:
        user_updates["full_name"] = body.full_name.strip()
    if body.phone is not None:
        user_updates["phone"] = body.phone.strip()
    if body.email is not None:
        user_updates["email"] = body.email.strip() or None

    profile_updates: dict = {}
    if body.address is not None:
        profile_updates["address"] = body.address.strip() or None
    if body.dob is not None:
        profile_updates["dob"] = body.dob
    if body.guardian_name is not None:
        profile_updates["guardian_name"] = body.guardian_name.strip() or None
    if body.guardian_phone is not None:
        profile_updates["guardian_phone"] = body.guardian_phone.strip() or None

    if not user_updates and not profile_updates:
        raise AppError("EMPTY_UPDATE", "No profile fields provided to update", status_code=400)

    try:
        if user_updates:
            set_sql = ", ".join(f"{k} = :{k}" for k in user_updates)
            user_updates["uid"] = uid
            await db.execute(text(f"UPDATE users SET {set_sql} WHERE id = :uid"), user_updates)
        if profile_updates:
            set_sql = ", ".join(f"{k} = :{k}" for k in profile_updates)
            profile_updates["uid"] = uid
            await db.execute(text(f"UPDATE learner_profiles SET {set_sql} WHERE user_id = :uid"), profile_updates)
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        if get_sqlstate(err) == "23505":
            msg = str(err.orig).lower()
            field = "email" if "email" in msg else "phone" if "phone" in msg else None
            raise AppError("CONFLICT", f"That {field or 'value'} is already in use", status_code=409, field=field)
        raise AppError("CONFLICT", "Could not update profile due to a database constraint", status_code=409)

    return await get_my_learner_profile(db=db, current_user=current_user)


@router.get("/{learner_id}")
async def get_learner_profile(
    learner_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    roles = current_user.get("roles") or []
    is_privileged = bool(current_user.get("is_admin") or any(r in ("owner", "office", "instructor") for r in roles))
    if not is_privileged and str(learner_id) != str(current_user["id"]):
        raise AppError("FORBIDDEN", "You can only view your own profile", status_code=403)

    row = (
        await db.execute(
            text(
                """
                SELECT lp.user_id AS id, lp.user_id, lp.lead_id,
                       u.full_name, u.phone, u.email,
                       lp.address, lp.dob, lp.gender, lp.docs_complete,
                       lp.guardian_name, lp.guardian_phone, lp.progress_code, lp.share_version,
                       u.created_at
                FROM learner_profiles lp
                JOIN users u ON u.id = lp.user_id
                WHERE lp.user_id = :id
                """
            ),
            {"id": str(learner_id)},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Learner not found", status_code=404)
    return dict(row)


@router.get("/{learner_id}/timeline")
async def learner_timeline(
    learner_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    learner = (
        await db.execute(
            text(
                """
                SELECT lp.user_id AS id, lp.user_id, lp.lead_id,
                       u.full_name, u.phone, u.email,
                       lp.address, lp.dob, lp.gender, lp.docs_complete,
                       lp.guardian_name, lp.guardian_phone, lp.progress_code, lp.share_version,
                       u.created_at
                FROM learner_profiles lp
                JOIN users u ON u.id = lp.user_id
                WHERE lp.user_id = :id
                """
            ),
            {"id": str(learner_id)},
        )
    ).mappings().first()
    if not learner:
        raise AppError("NOT_FOUND", "Learner not found", status_code=404)

    roles = current_user.get("roles") or []
    is_privileged = bool(current_user.get("is_admin") or any(r in ("owner", "office", "instructor") for r in roles))
    if not is_privileged and str(learner["user_id"]) != str(current_user["id"]):
        raise AppError("FORBIDDEN", "You can only view your own timeline", status_code=403)

    enrollments = (await db.execute(text("SELECT * FROM enrollments WHERE learner_id = :id ORDER BY enrolled_at DESC"), {"id": str(learner_id)})).mappings().all()
    lessons = (
        await db.execute(
            text(
                """
                SELECT
                    l.id, l.enrollment_id, l.learner_id, l.instructor_id, l.vehicle_id,
                    l.vehicle_kind, lower(l.slot) AS start_time, upper(l.slot) AS end_time,
                    l.status, l.home_pickup, l.is_extra_lesson, l.created_at,
                    iu.full_name AS instructor_name,
                    v.reg_number AS vehicle_reg,
                    n.rating, n.notes AS note_text
                FROM lessons l
                LEFT JOIN instructor_profiles ip ON ip.user_id = l.instructor_id
                LEFT JOIN users iu ON iu.id = ip.user_id
                LEFT JOIN vehicles v ON v.id = l.vehicle_id
                LEFT JOIN lesson_notes n ON n.lesson_id = l.id
                WHERE l.learner_id = :id
                ORDER BY lower(l.slot) DESC
                LIMIT 50
                """
            ),
            {"id": str(learner_id)},
        )
    ).mappings().all()
    payments = (await db.execute(text("SELECT * FROM payments WHERE learner_id = :id ORDER BY paid_at DESC LIMIT 50"), {"id": str(learner_id)})).mappings().all()
    licence = (await db.execute(text("SELECT * FROM licence_tracking WHERE learner_id = :id"), {"id": str(learner_id)})).mappings().first()

    return {
        "learner": dict(learner),
        "enrollments": [dict(e) for e in enrollments],
        "licence": dict(licence) if licence else None,
        "lessons": [dict(l) for l in lessons],
        "payments": [dict(p) for p in payments],
    }


@router.post("/{learner_id}/documents", status_code=201)
async def upload_document(
    learner_id: UUID,
    doc_type: str = Form(..., description="id_proof | address_proof | photo | signature"),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("office", "owner", "learner")),
):
    if doc_type not in ALLOWED_DOC_TYPES:
        raise AppError("INVALID_DOC_TYPE", f"Allowed types: {', '.join(sorted(ALLOWED_DOC_TYPES))}", status_code=422, field="doc_type")
    file_path = await save_upload(file, doc_type)
    doc = dict(
        (
            await db.execute(
                text("INSERT INTO documents (learner_id, doc_type, file_path) VALUES (:learner_id, :doc_type, :file_path) RETURNING id, learner_id, doc_type, file_path, verified, uploaded_at"),
                {"learner_id": str(learner_id), "doc_type": doc_type, "file_path": file_path},
            )
        ).mappings().one()
    )
    uploaded = set((await db.execute(text("SELECT DISTINCT doc_type FROM documents WHERE learner_id = :id"), {"id": str(learner_id)})).scalars().all())
    if REQUIRED_DOCS.issubset(uploaded):
        await db.execute(text("UPDATE learner_profiles SET docs_complete = true WHERE user_id = :id"), {"id": str(learner_id)})
    await db.commit()
    return doc


@router.get("/{learner_id}/documents/checklist")
async def document_checklist(
    learner_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("office", "owner", "learner")),
):
    uploaded = set((await db.execute(text("SELECT DISTINCT doc_type FROM documents WHERE learner_id = :id"), {"id": str(learner_id)})).scalars().all())
    missing = sorted(REQUIRED_DOCS - uploaded)
    return {"learner_id": str(learner_id), "uploaded": sorted(uploaded), "missing": missing, "docs_complete": len(missing) == 0}


@router.get("/{learner_id}/enrollment-pdf")
async def download_enrollment_pdf(
    learner_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    row = (
        await db.execute(
            text(
                """
                SELECT
                    e.id AS enrollment_id, e.enrolled_at, e.total_lessons, e.signature_path,
                    lp.user_id AS learner_id, lp.user_id AS learner_user_id,
                    u.full_name, u.phone, lp.dob, lp.gender, lp.address, lp.docs_complete,
                    c.name AS course_name, c.vehicle_kind, c.fee_amount,
                    c.rto_fee_amount, c.extra_lesson_fee
                FROM learner_profiles lp
                JOIN users u ON u.id = lp.user_id
                JOIN enrollments e ON e.learner_id = lp.user_id
                JOIN courses c ON c.id = e.course_id
                WHERE lp.user_id = :id
                ORDER BY e.enrolled_at DESC
                LIMIT 1
                """
            ),
            {"id": str(learner_id)},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "No enrollment found for this learner", status_code=404)

    roles = current_user.get("roles") or []
    is_privileged = bool(current_user.get("is_admin") or any(r in ("owner", "office") for r in roles))
    if not is_privileged and str(row["learner_user_id"]) != str(current_user["id"]):
        raise AppError("FORBIDDEN", "You can only view your own enrollment PDF", status_code=403)

    pdf_bytes = render_enrollment_pdf(dict(row), signature_path=row["signature_path"])
    return Response(content=pdf_bytes, media_type="application/pdf", headers={"Content-Disposition": f'inline; filename="enrollment_{learner_id}.pdf"'})
