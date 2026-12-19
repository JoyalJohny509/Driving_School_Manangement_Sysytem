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
                SELECT id, full_name, email, role, password_hash, is_active
                FROM users
                WHERE email = :email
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
        },
    }


@router.get("/auth/me")
async def me(current_user: dict = Depends(get_current_user)):
    return current_user