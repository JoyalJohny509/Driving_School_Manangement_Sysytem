from uuid import UUID
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import get_current_user, require_role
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
    _: dict = Depends(require_role("office", "owner", "instructor")),
):
    where = "WHERE full_name ILIKE :q OR phone ILIKE :q" if q else ""
    params = {"limit": limit, "offset": offset}
    if q:
        params["q"] = f"%{q}%"

    rows = await db.execute(
        text(
            f"""
            SELECT id, full_name, phone, address, dob, gender, docs_complete, created_at
            FROM learners {where}
            ORDER BY created_at DESC
            LIMIT :limit OFFSET :offset
            """
        ),
        params,
    )
    total = await db.execute(text(f"SELECT COUNT(*) FROM learners {where}"), params)
    return {
        "items": [dict(r) for r in rows.mappings().all()],
        "total": total.scalar_one(),
        "limit": limit,
        "offset": offset,
    }


@router.get("/{learner_id}/timeline")
async def learner_timeline(
    learner_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    learner = (
        await db.execute(text("SELECT * FROM learners WHERE id = :id"), {"id": str(learner_id)})
    ).mappings().first()
    if not learner:
        raise AppError("NOT_FOUND", "Learner not found", status_code=404)

    # Ownership check: learners can only view their own timeline
    if current_user["role"] == "learner" and str(learner["user_id"]) != str(current_user["id"]):
        raise AppError("FORBIDDEN", "You can only view your own timeline", status_code=403)

    enrollments = (
        await db.execute(
            text("SELECT * FROM enrollments WHERE learner_id = :id ORDER BY enrolled_at DESC"),
            {"id": str(learner_id)},
        )
    ).mappings().all()
    lessons = (
        await db.execute(
            text("SELECT * FROM lessons WHERE learner_id = :id ORDER BY created_at DESC LIMIT 50"),
            {"id": str(learner_id)},
        )
    ).mappings().all()
    payments = (
        await db.execute(
            text("SELECT * FROM payments WHERE learner_id = :id ORDER BY created_at DESC LIMIT 50"),
            {"id": str(learner_id)},
        )
    ).mappings().all()
    licence = (
        await db.execute(
            text("SELECT * FROM licence_tracking WHERE learner_id = :id"),
            {"id": str(learner_id)},
        )
    ).mappings().first()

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
    _: dict = Depends(require_role("office", "owner", "learner")),
):
    if doc_type not in ALLOWED_DOC_TYPES:
        raise AppError("INVALID_DOC_TYPE", f"Allowed types: {', '.join(sorted(ALLOWED_DOC_TYPES))}", status_code=422)

    file_path = await save_upload(file, doc_type)

    doc = dict(
        (
            await db.execute(
                text(
                    """
                    INSERT INTO documents (learner_id, doc_type, file_path)
                    VALUES (:learner_id, :doc_type, :file_path)
                    RETURNING id, learner_id, doc_type, file_path, verified, uploaded_at
                    """
                ),
                {"learner_id": str(learner_id), "doc_type": doc_type, "file_path": file_path},
            )
        ).mappings().one()
    )

    # Auto-update learners.docs_complete if all 4 required doc types exist
    uploaded = set(
        (
            await db.execute(
                text("SELECT DISTINCT doc_type FROM documents WHERE learner_id = :id"),
                {"id": str(learner_id)},
            )
        ).scalars().all()
    )
    if REQUIRED_DOCS.issubset(uploaded):
        await db.execute(
            text("UPDATE learners SET docs_complete = true WHERE id = :id"),
            {"id": str(learner_id)},
        )

    await db.commit()
    return doc


@router.get("/{learner_id}/documents/checklist")
async def document_checklist(
    learner_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("office", "owner", "learner")),
):
    uploaded = set(
        (
            await db.execute(
                text("SELECT DISTINCT doc_type FROM documents WHERE learner_id = :id"),
                {"id": str(learner_id)},
            )
        ).scalars().all()
    )
    missing = sorted(REQUIRED_DOCS - uploaded)
    return {
        "learner_id": str(learner_id),
        "uploaded": sorted(uploaded),
        "missing": missing,
        "docs_complete": len(missing) == 0,
    }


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
                    lr.id AS learner_id, lr.user_id AS learner_user_id,
                    lr.full_name, lr.phone, lr.dob, lr.gender, lr.address, lr.docs_complete,
                    c.name AS course_name, c.vehicle_kind, c.fee_amount,
                    c.rto_fee_amount, c.extra_lesson_fee
                FROM learners lr
                JOIN enrollments e ON e.learner_id = lr.id
                JOIN courses c ON c.id = e.course_id
                WHERE lr.id = :id
                ORDER BY e.enrolled_at DESC
                LIMIT 1
                """
            ),
            {"id": str(learner_id)},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "No enrollment found for this learner", status_code=404)

    if current_user["role"] == "learner" and str(row["learner_user_id"]) != str(current_user["id"]):
        raise AppError("FORBIDDEN", "You can only view your own enrollment PDF", status_code=403)

    pdf_bytes = render_enrollment_pdf(dict(row), signature_path=row["signature_path"])
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="enrollment_{learner_id}.pdf"'},
    )