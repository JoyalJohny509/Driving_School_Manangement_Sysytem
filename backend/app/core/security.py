from datetime import datetime, timedelta, timezone
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import ExpiredSignatureError, JWTError, jwt
from passlib.context import CryptContext

from app.core.config import settings
from app.core.errors import AppError

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain: str, hashed: str) -> bool:
    if not hashed:
        return False
    return pwd_context.verify(plain, hashed)


def create_access_token(
    user_id: str,
    roles: list[str],
    name: str,
    email: str | None = None,
    phone: str | None = None,
    is_admin: bool = False,
) -> str:
    expire = datetime.now(timezone.utc) + timedelta(hours=12)
    primary_role = "owner" if "owner" in roles else (roles[0] if roles else "learner")
    payload = {
        "sub": str(user_id),
        "roles": roles,
        "role": primary_role,
        "is_admin": bool(is_admin or "owner" in roles),
        "name": name,
        "email": email,
        "phone": phone,
        "exp": expire,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_share_token(learner_id: str, share_version: int, expires_days: int = 7) -> tuple[str, datetime]:
    expire = datetime.now(timezone.utc) + timedelta(days=max(1, min(expires_days, 90)))
    payload = {
        "sub": str(learner_id),
        "purpose": "parent_progress",
        "sv": int(share_version),
        "exp": expire,
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm), expire


def decode_share_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except ExpiredSignatureError:
        raise AppError("SHARE_LINK_EXPIRED", "This share link has expired. Ask the learner or office for a new link.", status_code=401)
    except JWTError:
        raise AppError("INVALID_SHARE_TOKEN", "Invalid share link.", status_code=401)
    if payload.get("purpose") != "parent_progress" or "sub" not in payload or "sv" not in payload:
        raise AppError("INVALID_SHARE_TOKEN", "Invalid share link.", status_code=401)
    return {"learner_id": str(payload["sub"]), "share_version": int(payload["sv"])}


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    if not creds:
        raise AppError("UNAUTHORIZED", "Missing authentication token", status_code=401)
    try:
        payload = jwt.decode(creds.credentials, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        if payload.get("purpose") == "parent_progress":
            raise AppError("INVALID_TOKEN", "Share tokens cannot access authenticated endpoints", status_code=401)
        roles = payload.get("roles")
        if not isinstance(roles, list) or not roles:
            legacy_role = payload.get("role")
            roles = [legacy_role] if legacy_role else []
        is_admin = bool(payload.get("is_admin") or "owner" in roles)
        primary_role = "owner" if "owner" in roles else (roles[0] if roles else "")
        return {
            "id": payload["sub"],
            "roles": roles,
            "role": primary_role,
            "is_admin": is_admin,
            "name": payload.get("name", ""),
            "full_name": payload.get("name", ""),
            "email": payload.get("email"),
            "phone": payload.get("phone"),
        }
    except (JWTError, KeyError, ValueError):
        raise AppError("INVALID_TOKEN", "Token is invalid or expired", status_code=401)


def require_roles(*allowed_roles: str):
    async def checker(user: dict = Depends(get_current_user)) -> dict:
        user_roles = user.get("roles") or []
        if "owner" in user_roles or user.get("is_admin"):
            return user
        if not any(r in allowed_roles for r in user_roles):
            raise AppError("FORBIDDEN", f"Requires one of roles: {', '.join(allowed_roles)}", status_code=403)
        return user

    return checker


require_role = require_roles
