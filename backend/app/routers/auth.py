from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import create_access_token, get_current_user, verify_password
from app.schemas.auth import LoginRequest, LoginResponse, UserOut

router = APIRouter(tags=["Auth & Health"])


@router.get("/health")
async def health(db: AsyncSession = Depends(get_db)):
    try:
        await db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception:
        return {"status": "degraded", "database": "unreachable"}


@router.post("/auth/login", response_model=LoginResponse)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        text("SELECT id, name, email, password_hash, role FROM users WHERE email = :email"),
        {"email": body.email},
    )
    user = result.mappings().first()

    if not user or not verify_password(body.password, user["password_hash"]):
        raise AppError("INVALID_CREDENTIALS", "Incorrect email or password", status_code=401)

    token = create_access_token(
        user_id=user["id"], role=user["role"], name=user["name"], email=user["email"]
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "role": user["role"],
        },
    }


@router.get("/auth/me", response_model=UserOut)
async def auth_me(current_user: dict = Depends(get_current_user)):
    return current_user