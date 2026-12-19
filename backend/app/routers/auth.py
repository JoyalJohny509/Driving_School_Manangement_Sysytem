import re
import secrets
import time as time_mod
from collections import defaultdict

from fastapi import APIRouter, Depends, Request
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import AppError, get_sqlstate
from app.core.security import create_access_token, get_current_user, hash_password, verify_password
from app.schemas.auth import ActivateRequest, LoginRequest, SignupRequest

router = APIRouter(tags=["Auth & Health"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
LETTER_RE = re.compile(r"[A-Za-z]")
DIGIT_RE = re.compile(r"\d")
PROGRESS_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"

_LOGIN_ATTEMPTS: dict[str, list[float]] = defaultdict(list)
_RATE_WINDOW_SEC = 60
_MAX_LOGIN_ATTEMPTS = 15


def generate_progress_code() -> str:
    p1 = "".join(secrets.choice(PROGRESS_CODE_ALPHABET) for _ in range(4))
    p2 = "".join(secrets.choice(PROGRESS_CODE_ALPHABET) for _ in range(4))
    return f"FG-{p1}-{p2}"


def normalize_phone(raw: str, field: str = "phone") -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) != 10:
        raise AppError("INVALID_PHONE", "Enter a valid 10-digit mobile number", status_code=422, field=field)
    return digits


def validate_email_format(raw: str | None, field: str = "email") -> str | None:
    if raw is None:
        return None
    cleaned = raw.strip().lower()
    if not cleaned:
        return None
    if not EMAIL_RE.match(cleaned):
        raise AppError("VALIDATION_ERROR", "Enter a valid email address", status_code=422, field=field)
    return cleaned


def validate_password_strength(password: str, field: str = "password") -> None:
    if len(password) < 8 or not LETTER_RE.search(password) or not DIGIT_RE.search(password):
        raise AppError(
            "WEAK_PASSWORD",
            "Password must be at least 8 characters and include at least 1 letter and 1 number",
            status_code=422,
            field=field,
        )


def _check_rate_limit(key: str) -> None:
    now = time_mod.monotonic()
    recent = [t for t in _LOGIN_ATTEMPTS[key] if now - t < _RATE_WINDOW_SEC]
    _LOGIN_ATTEMPTS[key] = recent
    if len(recent) >= _MAX_LOGIN_ATTEMPTS:
        raise AppError("TOO_MANY_ATTEMPTS", "Too many login attempts. Please wait a minute and try again.", status_code=429)


def _record_failed_attempt(key: str) -> None:
    _LOGIN_ATTEMPTS[key].append(time_mod.monotonic())


def _clear_attempts(key: str) -> None:
    _LOGIN_ATTEMPTS.pop(key, None)


async def hydrate_user(db: AsyncSession, user_id: str) -> dict:
    user_row = (
        await db.execute(
            text(
                """
                SELECT u.id, u.full_name, u.phone, u.email, u.is_active, u.created_at,
                       COALESCE(
                           ARRAY_AGG(r.name::text ORDER BY r.id) FILTER (WHERE r.id IS NOT NULL),
                           ARRAY[]::text[]
                       ) AS roles,
                       COALESCE(BOOL_OR(r.is_admin), FALSE) AS is_admin
                FROM users u
                LEFT JOIN user_roles ur ON ur.user_id = u.id
                LEFT JOIN roles r ON r.id = ur.role_id
                WHERE u.id = :uid
                GROUP BY u.id
                """
            ),
            {"uid": user_id},
        )
    ).mappings().first()
    if not user_row:
        raise AppError("NOT_FOUND", "User not found", status_code=404)

    roles = list(user_row["roles"] or [])
    is_admin = bool(user_row["is_admin"] or "owner" in roles)
    primary_role = "owner" if "owner" in roles else (roles[0] if roles else "learner")

    lr = (
        await db.execute(
            text(
                """
                SELECT user_id, lead_id, address, dob, gender, docs_complete,
                       guardian_name, guardian_phone, progress_code, share_version
                FROM learner_profiles WHERE user_id = :uid
                """
            ),
            {"uid": user_id},
        )
    ).mappings().first()

    ins = (
        await db.execute(
            text(
                """
                SELECT user_id, gender, shift_start, shift_end, hourly_rate, is_available
                FROM instructor_profiles WHERE user_id = :uid
                """
            ),
            {"uid": user_id},
        )
    ).mappings().first()

    return {
        "id": str(user_row["id"]),
        "full_name": user_row["full_name"],
        "name": user_row["full_name"],
        "phone": user_row["phone"],
        "email": user_row["email"],
        "is_active": bool(user_row["is_active"]),
        "roles": roles,
        "role": primary_role,
        "is_admin": is_admin,
        "learner_id": str(lr["user_id"]) if lr else None,
        "instructor_id": str(ins["user_id"]) if ins else None,
        "shift_start": ins["shift_start"].isoformat() if ins and ins["shift_start"] else None,
        "shift_end": ins["shift_end"].isoformat() if ins and ins["shift_end"] else None,
        "learner_profile": (
            {
                "user_id": str(lr["user_id"]),
                "lead_id": str(lr["lead_id"]) if lr["lead_id"] else None,
                "address": lr["address"],
                "dob": lr["dob"].isoformat() if lr["dob"] else None,
                "gender": lr["gender"],
                "docs_complete": bool(lr["docs_complete"]),
                "guardian_name": lr["guardian_name"],
                "guardian_phone": lr["guardian_phone"],
                "progress_code": lr["progress_code"],
                "share_version": int(lr["share_version"]),
            }
            if lr
            else None
        ),
        "instructor_profile": (
            {
                "user_id": str(ins["user_id"]),
                "gender": ins["gender"],
                "shift_start": ins["shift_start"].isoformat() if ins["shift_start"] else None,
                "shift_end": ins["shift_end"].isoformat() if ins["shift_end"] else None,
                "hourly_rate": float(ins["hourly_rate"]),
                "is_available": bool(ins["is_available"]),
            }
            if ins
            else None
        ),
    }


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    try:
        await db.execute(text("SELECT 1"))
        return {"status": "ok", "database": "connected"}
    except Exception:
        return {"status": "degraded", "database": "unreachable"}


@router.post("/auth/signup", status_code=201)
async def signup(body: SignupRequest, db: AsyncSession = Depends(get_db)):
    role = (body.role or "learner").strip().lower()
    if role != "learner":
        raise AppError(
            "ROLE_NOT_ALLOWED",
            "Public signup is only allowed for learner accounts. Parents track progress without logging in on /track.",
            status_code=403,
            field="role",
        )

    full_name = (body.full_name or "").strip()
    if not full_name:
        raise AppError("VALIDATION_ERROR", "Full name is required", status_code=422, field="full_name")

    phone = normalize_phone(body.phone, field="phone")
    email = validate_email_format(body.email, field="email")
    validate_password_strength(body.password, field="password")
    guardian_phone = (
        normalize_phone(body.guardian_phone, field="guardian_phone")
        if body.guardian_phone and body.guardian_phone.strip()
        else None
    )
    guardian_name = (body.guardian_name or "").strip() or None

    existing_phone = (
        await db.execute(text("SELECT id, password_hash FROM users WHERE phone = :phone LIMIT 1"), {"phone": phone})
    ).mappings().first()
    if existing_phone:
        if existing_phone["password_hash"] is None:
            raise AppError(
                "PHONE_ALREADY_EXISTS",
                "This mobile number is already registered by the front desk. Please activate your account to set a password.",
                status_code=409,
                field="phone",
            )
        raise AppError("PHONE_ALREADY_EXISTS", "An account with this mobile number already exists", status_code=409, field="phone")

    try:
        user_row = (
            await db.execute(
                text(
                    """
                    INSERT INTO users (full_name, phone, email, password_hash, is_active)
                    VALUES (:full_name, :phone, :email, :password_hash, TRUE)
                    RETURNING id
                    """
                ),
                {"full_name": full_name, "phone": phone, "email": email, "password_hash": hash_password(body.password)},
            )
        ).mappings().one()
        uid = str(user_row["id"])

        role_id = (await db.execute(text("SELECT id FROM roles WHERE name = 'learner' LIMIT 1"))).scalar_one()
        await db.execute(
            text("INSERT INTO user_roles (user_id, role_id) VALUES (:user_id, :role_id)"),
            {"user_id": uid, "role_id": role_id},
        )
        await db.execute(
            text(
                """
                INSERT INTO learner_profiles (user_id, guardian_name, guardian_phone, progress_code, share_version)
                VALUES (:uid, :gname, :gphone, :pcode, 1)
                """
            ),
            {"uid": uid, "gname": guardian_name, "gphone": guardian_phone, "pcode": generate_progress_code()},
        )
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
        raise AppError("CONFLICT", "Could not create account due to a conflict", status_code=409)

    hydrated = await hydrate_user(db, uid)
    token = create_access_token(
        user_id=uid,
        roles=hydrated["roles"],
        name=hydrated["full_name"],
        email=hydrated["email"],
        phone=hydrated["phone"],
        is_admin=hydrated["is_admin"],
    )
    return {"access_token": token, "token_type": "bearer", "user": hydrated}


@router.post("/auth/login")
async def login(body: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    raw_identifier = (body.identifier or body.email or "").strip()
    if not raw_identifier:
        raise AppError("VALIDATION_ERROR", "Email or 10-digit mobile number is required", status_code=422, field="identifier")
    if not body.password:
        raise AppError("VALIDATION_ERROR", "Password is required", status_code=422, field="password")

    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"{client_ip}:{raw_identifier.lower()}"
    _check_rate_limit(rate_key)

    if "@" in raw_identifier:
        lookup_value = raw_identifier.lower()
        where_sql = "LOWER(u.email) = :val"
    else:
        digits = re.sub(r"\D", "", raw_identifier)
        if len(digits) == 12 and digits.startswith("91"):
            digits = digits[2:]
        elif len(digits) == 11 and digits.startswith("0"):
            digits = digits[1:]
        lookup_value = digits or raw_identifier
        where_sql = "u.phone = :val"

    row = (
        await db.execute(
            text(f"SELECT u.id, u.full_name, u.email, u.phone, u.password_hash, u.is_active FROM users u WHERE {where_sql} LIMIT 1"),
            {"val": lookup_value},
        )
    ).mappings().first()

    if not row:
        _record_failed_attempt(rate_key)
        raise AppError("INVALID_CREDENTIALS", "Invalid email/phone or password", status_code=401)
    if not row["is_active"]:
        raise AppError("ACCOUNT_DISABLED", "This account has been disabled. Contact the driving school office.", status_code=403)
    if row["password_hash"] is None:
        raise AppError("PASSWORD_NOT_SET", "This walk-in account has not set a password yet. Please activate your account first.", status_code=403)
    if not verify_password(body.password, row["password_hash"]):
        _record_failed_attempt(rate_key)
        raise AppError("INVALID_CREDENTIALS", "Invalid email/phone or password", status_code=401)

    _clear_attempts(rate_key)
    uid = str(row["id"])
    hydrated = await hydrate_user(db, uid)
    token = create_access_token(
        user_id=uid,
        roles=hydrated["roles"],
        name=hydrated["full_name"],
        email=hydrated["email"],
        phone=hydrated["phone"],
        is_admin=hydrated["is_admin"],
    )
    return {"access_token": token, "token_type": "bearer", "user": hydrated}


@router.post("/auth/activate")
async def activate_walk_in(body: ActivateRequest, db: AsyncSession = Depends(get_db)):
    if not settings.demo_mode:
        raise AppError("ACTIVATION_DISABLED", "Self-service walk-in activation is only available in demo mode.", status_code=403)

    phone = normalize_phone(body.phone, field="phone")
    full_name = (body.full_name or "").strip()
    if not full_name:
        raise AppError("VALIDATION_ERROR", "Full name is required", status_code=422, field="full_name")
    email = validate_email_format(body.email, field="email")
    validate_password_strength(body.password, field="password")

    row = (
        await db.execute(text("SELECT id, full_name, password_hash, is_active FROM users WHERE phone = :phone LIMIT 1"), {"phone": phone})
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "No front-desk account found for this mobile number", status_code=404, field="phone")
    if not row["is_active"]:
        raise AppError("ACCOUNT_DISABLED", "This account is disabled", status_code=403)
    if row["password_hash"] is not None:
        raise AppError("ALREADY_ACTIVATED", "This account already has a password. Please sign in instead.", status_code=409)
    if row["full_name"].strip().lower() != full_name.lower():
        raise AppError("VALIDATION_ERROR", "Full name does not match our front-desk record for this mobile number", status_code=422, field="full_name")

    try:
        await db.execute(
            text("UPDATE users SET password_hash = :password_hash, email = COALESCE(email, :email) WHERE id = :uid AND password_hash IS NULL"),
            {"password_hash": hash_password(body.password), "email": email, "uid": str(row["id"])},
        )
        await db.commit()
    except IntegrityError as err:
        await db.rollback()
        if get_sqlstate(err) == "23505":
            raise AppError("EMAIL_ALREADY_EXISTS", "An account with this email already exists", status_code=409, field="email")
        raise

    uid = str(row["id"])
    hydrated = await hydrate_user(db, uid)
    token = create_access_token(
        user_id=uid,
        roles=hydrated["roles"],
        name=hydrated["full_name"],
        email=hydrated["email"],
        phone=hydrated["phone"],
        is_admin=hydrated["is_admin"],
    )
    return {"access_token": token, "token_type": "bearer", "user": hydrated}


@router.get("/auth/me")
async def me(current_user: dict = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await hydrate_user(db, str(current_user["id"]))
