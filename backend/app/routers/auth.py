from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import create_access_token, get_current_user, verify_password
from app.schemas.auth import LoginRequest

router = APIRouter(tags=["Auth & Health"])


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    try:
        await db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception:
        return {"status": "degraded", "database": "unreachable"}


@router.post("/auth/login")
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    row = (
        await db.execute(
            text(
                """
                SELECT u.id, u.full_name, u.email, u.role, u.password_hash, u.is_active,
                       ins.id AS instructor_id,
                       ins.shift_start,
                       ins.shift_end,
                       lr.id AS learner_id
                FROM users u
                LEFT JOIN instructors ins ON ins.user_id = u.id
                LEFT JOIN learners lr ON lr.user_id = u.id OR lr.parent_user_id = u.id
                WHERE u.email = :email
                ORDER BY (lr.user_id = u.id) DESC NULLS LAST
                LIMIT 1
                """
            ),
            {"email": body.email},
        )
    ).mappings().first()

    if not row or not row["is_active"] or not verify_password(body.password, row["password_hash"]):
        raise AppError("INVALID_CREDENTIALS", "Invalid email or password", status_code=401)

    token = create_access_token(
        str(row["id"]),
        str(row["role"]),
        row["full_name"],
        row["email"],
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": str(row["id"]),
            "full_name": row["full_name"],
            "email": row["email"],
            "role": str(row["role"]),
            "instructor_id": str(row["instructor_id"]) if row["instructor_id"] else None,
            "shift_start": row["shift_start"].isoformat() if row["shift_start"] else None,
            "shift_end": row["shift_end"].isoformat() if row["shift_end"] else None,
            "learner_id": str(row["learner_id"]) if row["learner_id"] else None,
        },
    }


@router.get("/auth/me")
async def me(
    current_user: dict = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    uid = str(current_user["id"])
    ins = (
        await db.execute(
            text("SELECT id, shift_start, shift_end FROM instructors WHERE user_id = :uid LIMIT 1"),
            {"uid": uid},
        )
    ).mappings().first()
    lr = (
        await db.execute(
            text(
                """
                SELECT id FROM learners
                WHERE user_id = :uid OR parent_user_id = :uid
                ORDER BY (user_id = :uid) DESC
                LIMIT 1
                """
            ),
            {"uid": uid},
        )
    ).mappings().first()
    return {
        **current_user,
        "instructor_id": str(ins["id"]) if ins else None,
        "shift_start": ins["shift_start"].isoformat() if ins and ins["shift_start"] else None,
        "shift_end": ins["shift_end"].isoformat() if ins and ins["shift_end"] else None,
        "learner_id": str(lr["id"]) if lr else None,
    }