"""File upload and phone canvas e-signature storage on Docker volume."""

from __future__ import annotations

import base64
import binascii
import os
import re
import uuid
from pathlib import Path
from uuid import UUID

from fastapi import HTTPException, UploadFile

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "/app/uploads")).resolve()
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".pdf"}
MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB
SAFE_CATEGORY_RE = re.compile(r"^[a-zA-Z0-9_-]+$")


def _safe_category(category: str) -> str:
    if not SAFE_CATEGORY_RE.match(category):
        raise HTTPException(
            status_code=400,
            detail={
                "error": "INVALID_CATEGORY",
                "message": "Upload category may only contain letters, numbers, underscores, and hyphens.",
            },
        )
    return category


async def save_upload(file: UploadFile, category: str) -> str:
    """Validate and save an uploaded document/photo. Returns path relative to UPLOAD_DIR."""
    safe_cat = _safe_category(category)
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "INVALID_FILE_TYPE",
                "message": "Only JPG, PNG, and PDF files are allowed.",
            },
        )

    content = await file.read()
    if len(content) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "FILE_TOO_LARGE",
                "message": "File must be smaller than 5 MB.",
            },
        )

    folder = UPLOAD_DIR / safe_cat
    folder.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{ext}"
    (folder / filename).write_bytes(content)
    return f"{safe_cat}/{filename}"


def save_signature_base64(data_url: str, learner_id: UUID | str) -> str:
    """Decode and save a phone canvas e-signature PNG. Returns path relative to UPLOAD_DIR."""
    encoded = data_url.split(",", 1)[1] if "," in data_url else data_url
    try:
        raw_bytes = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "INVALID_SIGNATURE",
                "message": "Signature payload is not valid base64 image data.",
            },
        ) from exc

    if not raw_bytes:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "INVALID_SIGNATURE",
                "message": "Signature image is empty.",
            },
        )

    if len(raw_bytes) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=400,
            detail={
                "error": "FILE_TOO_LARGE",
                "message": "Signature image must be smaller than 5 MB.",
            },
        )

    folder = UPLOAD_DIR / "signatures"
    folder.mkdir(parents=True, exist_ok=True)
    safe_id = str(learner_id).replace("/", "_").replace("\\", "_")
    filename = f"sig_{safe_id}_{uuid.uuid4().hex[:8]}.png"
    (folder / filename).write_bytes(raw_bytes)
    return f"signatures/{filename}"
