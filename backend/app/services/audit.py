"""Append-only operational audit trail aligned with db/schema.sql (audit_log table)."""

from __future__ import annotations

import json
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def log_audit(
    db: AsyncSession,
    actor_user_id: UUID | str | None,
    action: str,
    entity_type: str,
    entity_id: UUID | str | None = None,
    payload: dict[str, Any] | None = None,
    commit: bool = False,
) -> None:
    """Record an operational event in audit_log."""
    await db.execute(
        text(
            """
            INSERT INTO audit_log (actor_user_id, action, entity_type, entity_id, payload)
            VALUES (:actor_user_id, :action, :entity_type, :entity_id, CAST(:payload AS jsonb))
            """
        ),
        {
            "actor_user_id": str(actor_user_id) if actor_user_id is not None else None,
            "action": action,
            "entity_type": entity_type,
            "entity_id": str(entity_id) if entity_id is not None else None,
            "payload": json.dumps(payload or {}, default=str),
        },
    )
    if commit:
        await db.commit()
