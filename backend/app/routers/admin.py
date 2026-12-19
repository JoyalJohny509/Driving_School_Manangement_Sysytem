from datetime import time
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError, get_sqlstate
from app.core.security import hash_password, require_roles
from app.routers.auth import (
    generate_progress_code,
    hydrate_user,
    normalize_phone,
    validate_email_format,
    validate_password_strength,
)
from app.services.audit import log_audit

router = APIRouter(prefix="/admin", tags=["Admin (Users & Roles)"])
VALID_ROLES = {"owner", "office", "instructor", "learner"}


class AdminUserCreate(BaseModel):
    full_name: str = Field(..., min_length=1)
    phone: str = Field(..., min_length=1)
    email: str | None = Field(default=None)
    password: str | None = Field(default=None)
    roles: list[str] = Field(..., min_length=1)
    is_active: bool = True
    gender: str | None = None
    shift_start: time = time(7, 0)
    shift_end: time = time(19, 0)
    hourly_rate: float = 350.0


class AdminUserRolesUpdate(BaseModel):
    roles: list[str] = Field(..., min_length=1)
    gender: str | None = None
    shift_start: time = time(7, 0)
    shift_end: time = time(19, 0)
    hourly_rate: float = 350.0


class AdminUserStatusUpdate(BaseModel):
    is_active: bool


async def _count_other_active_owners(db: AsyncSession, exclude_user_id: str) -> int:
    count = (
        await db.execute(
            text(
                """
                SELECT COUNT(DISTINCT u.id)
                FROM users u
                JOIN user_roles ur ON ur.user_id = u.id
                JOIN roles r ON r.id = ur.role_id
                WHERE u.is_active = TRUE AND (r.name = 'owner' OR r.is_admin = TRUE) AND u.id <> :exclude_id
                """
            ),
            {"exclude_id": exclude_user_id},
        )
    ).scalar_one()
    return int(count or 0)


async def _is_active_owner(db: AsyncSession, user_id: str) -> bool:
    row = (
        await db.execute(
            text(
                """
                SELECT 1 FROM users u
                JOIN user_roles ur ON ur.user_id = u.id
                JOIN roles r ON r.id = ur.role_id
                WHERE u.id = :uid AND u.is_active = TRUE AND (r.name = 'owner' OR r.is_admin = TRUE)
                LIMIT 1
                """
            ),
            {"uid": user_id},
        )
    ).first()
    return row is not None


async def _ensure_profile_rows(
    db: AsyncSession,
    user_id: str,
    roles: set[str],
    gender: str | None = None,
    shift_start: time = time(7, 0),
    shift_end: time = time(19, 0),
    hourly_rate: float = 350.0,
) -> None:
    if "learner" in roles:
        await db.execute(
            text(
                """
                INSERT INTO learner_profiles (user_id, progress_code, share_version)
                VALUES (:uid, :pcode, 1)
                ON CONFLICT (user_id) DO NOTHING
                """
            ),
            {"uid": user_id, "pcode": generate_progress_code()},
        )
    if "instructor" in roles:
        await db.execute(
            text(
                """
                INSERT INTO instructor_profiles (user_id, gender, shift_start, shift_end, hourly_rate, is_available)
                VALUES (:uid, :gender, :shift_start, :shift_end, :hourly_rate, TRUE)
                ON CONFLICT (user_id) DO NOTHING
                """
            ),
            {"uid": user_id, "gender": gender, "shift_start": shift_start, "shift_end": shift_end, "hourly_rate": hourly_rate},
        )


def _validate_roles_list(raw_roles: list[str]) -> list[str]:
    cleaned = sorted({(r or "").strip().lower() for r in raw_roles if (r or "").strip()})
    if not cleaned:
        raise AppError("VALIDATION_ERROR", "At least one role is required", status_code=422, field="roles")
    invalid = [r for r in cleaned if r not in VALID_ROLES]
    if invalid:
        raise AppError("INVALID_ROLE", f"Unsupported role(s): {', '.join(invalid)}", status_code=422, field="roles")
    return cleaned


@router.get("/users")
async def list_users(
    q: str | None = Query(default=None),
    role: str | None = Query(default=None),
    is_active: bool | None = Query(default=None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner")),
):
    conditions = ["1=1"]
    params: dict = {"limit": limit, "offset": offset}
    if q and q.strip():
        conditions.append("(full_name ILIKE :q OR phone ILIKE :q OR COALESCE(email, '') ILIKE :q)")
        params["q"] = f"%{q.strip()}%"
    if role and role.strip():
        conditions.append(":role = ANY(roles)")
        params["role"] = role.strip().lower()
    if is_active is not None:
        conditions.append("is_active = :is_active")
        params["is_active"] = is_active

    where_sql = " AND ".join(conditions)
    rows = (
        await db.execute(
            text(
                f"""
                SELECT id, full_name, phone, email, is_active, has_password,
                       roles, is_admin, created_at, updated_at
                FROM v_user_directory WHERE {where_sql}
                ORDER BY is_admin DESC, created_at DESC
                LIMIT :limit OFFSET :offset
                """
            ),
            params,
        )
    ).mappings().all()
    total = (await db.execute(text(f"SELECT COUNT(*) FROM v_user_directory WHERE {where_sql}"), params)).scalar_one()

    return {
        "total": int(total),
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": str(r["id"]),
                "full_name": r["full_name"],
                "phone": r["phone"],
                "email": r["email"],
                "is_active": bool(r["is_active"]),
                "has_password": bool(r["has_password"]),
                "roles": list(r["roles"] or []),
                "is_admin": bool(r["is_admin"]),
                "created_at": r["created_at"].isoformat() if r["created_at"] else None,
                "updated_at": r["updated_at"].isoformat() if r["updated_at"] else None,
            }
            for r in rows
        ],
    }


@router.post("/users", status_code=201)
async def create_user(
    body: AdminUserCreate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("owner")),
):
    full_name = (body.full_name or "").strip()
    if not full_name:
        raise AppError("VALIDATION_ERROR", "Full name is required", status_code=422, field="full_name")

    phone = normalize_phone(body.phone, field="phone")
    email = validate_email_format(body.email, field="email")
    roles = _validate_roles_list(body.roles)

    pw_hash: str | None = None
    if body.password is not None and body.password != "":
        validate_password_strength(body.password, field="password")
        pw_hash = hash_password(body.password)

    try:
        new_user = (
            await db.execute(
                text("INSERT INTO users (full_name, phone, email, password_hash, is_active) VALUES (:full_name, :phone, :email, :password_hash, :is_active) RETURNING id"),
                {"full_name": full_name, "phone": phone, "email": email, "password_hash": pw_hash, "is_active": body.is_active},
            )
        ).mappings().one()
        uid = str(new_user["id"])

        role_rows = (await db.execute(text("SELECT id, name::text AS name FROM roles WHERE name::text = ANY(:names)"), {"names": roles})).mappings().all()
        for rr in role_rows:
            await db.execute(
                text("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (:user_id, :role_id, :assigned_by) ON CONFLICT (user_id, role_id) DO NOTHING"),
                {"user_id": uid, "role_id": rr["id"], "assigned_by": str(current_user["id"])},
            )

        await _ensure_profile_rows(db, uid, set(roles), gender=body.gender, shift_start=body.shift_start, shift_end=body.shift_end, hourly_rate=body.hourly_rate)
        await log_audit(db=db, actor_user_id=current_user["id"], action="admin_create_user", entity_type="user", entity_id=uid, payload={"full_name": full_name, "phone": phone, "email": email, "roles": roles}, commit=False)
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        sqlstate = get_sqlstate(err)
        orig = str(err.orig).lower()
        if sqlstate == "23505":
            if "email" in orig:
                raise AppError("EMAIL_ALREADY_EXISTS", "An account with this email already exists", status_code=409, field="email")
            if "phone" in orig:
                raise AppError("PHONE_ALREADY_EXISTS", "An account with this mobile number already exists", status_code=409, field="phone")
        if sqlstate == "23514":
            raise AppError("VALIDATION_ERROR", orig.split("\n")[0], status_code=422)
        raise AppError("CONFLICT", "Could not create user", status_code=409)

    return await hydrate_user(db, uid)


@router.patch("/users/{user_id}/roles")
async def update_user_roles(
    user_id: UUID,
    body: AdminUserRolesUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("owner")),
):
    uid = str(user_id)
    if not (await db.execute(text("SELECT id FROM users WHERE id = :uid"), {"uid": uid})).first():
        raise AppError("NOT_FOUND", "User not found", status_code=404)

    roles = _validate_roles_list(body.roles)
    if "owner" not in roles and await _is_active_owner(db, uid) and await _count_other_active_owners(db, uid) == 0:
        raise AppError("LAST_OWNER_PROTECTED", "Cannot remove the owner role from the last active owner account", status_code=409, field="roles")

    try:
        role_rows = (await db.execute(text("SELECT id, name::text AS name FROM roles WHERE name::text = ANY(:names)"), {"names": roles})).mappings().all()
        target_role_ids = [r["id"] for r in role_rows]
        await db.execute(text("DELETE FROM user_roles WHERE user_id = :uid AND NOT (role_id = ANY(:keep_ids))"), {"uid": uid, "keep_ids": target_role_ids})
        for rr in role_rows:
            await db.execute(
                text("INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (:uid, :role_id, :assigned_by) ON CONFLICT (user_id, role_id) DO NOTHING"),
                {"uid": uid, "role_id": rr["id"], "assigned_by": str(current_user["id"])},
            )
        await _ensure_profile_rows(db, uid, set(roles), gender=body.gender, shift_start=body.shift_start, shift_end=body.shift_end, hourly_rate=body.hourly_rate)
        await log_audit(db=db, actor_user_id=current_user["id"], action="admin_update_user_roles", entity_type="user", entity_id=uid, payload={"roles": roles}, commit=False)
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        raise AppError("VALIDATION_ERROR", str(err.orig).split("\n")[0], status_code=422)

    return await hydrate_user(db, uid)


@router.patch("/users/{user_id}/status")
async def update_user_status(
    user_id: UUID,
    body: AdminUserStatusUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(require_roles("owner")),
):
    uid = str(user_id)
    if not (await db.execute(text("SELECT id FROM users WHERE id = :uid"), {"uid": uid})).first():
        raise AppError("NOT_FOUND", "User not found", status_code=404)

    if not body.is_active and await _is_active_owner(db, uid) and await _count_other_active_owners(db, uid) == 0:
        raise AppError("LAST_OWNER_PROTECTED", "Cannot deactivate the last active owner account", status_code=409, field="is_active")

    await db.execute(text("UPDATE users SET is_active = :is_active WHERE id = :uid"), {"is_active": body.is_active, "uid": uid})
    await log_audit(db=db, actor_user_id=current_user["id"], action="admin_update_user_status", entity_type="user", entity_id=uid, payload={"is_active": body.is_active}, commit=False)
    await db.commit()
    return await hydrate_user(db, uid)
