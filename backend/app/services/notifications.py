"""Shared notification helper aligned with db/schema.sql (notifications table)."""

from __future__ import annotations

import logging
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger("firstgear.notifications")


async def notify(
    db: AsyncSession,
    user_id: UUID | str,
    notif_type: str,
    message: str,
    channel: str = "whatsapp",
    commit: bool = True,
) -> None:
    """Save an in-app notification row and log a simulated outbound message."""
    await db.execute(
        text(
            """
            INSERT INTO notifications (user_id, type, message, channel)
            VALUES (:user_id, :type, :message, :channel)
            """
        ),
        {
            "user_id": str(user_id),
            "type": notif_type,
            "message": message,
            "channel": channel,
        },
    )
    if commit:
        await db.commit()

    logger.info(
        "[MOCK %s] user_id=%s | type=%s | %s",
        channel.upper(),
        user_id,
        notif_type,
        message,
    )
