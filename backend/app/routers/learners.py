from uuid import UUID
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import get_current_user, require_roles
from app.services.pdf import render_enrollment_pdf
from app.services.storage import save_upload

router = APIRouter(prefix="/learners", tags=["Learners & Documents"])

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
    lessons = (await db.execute(text("SELECT * FROM lessons WHERE learner_id = :id ORDER BY created_at DESC LIMIT 50"), {"id": str(learner_id)})).mappings().all()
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
