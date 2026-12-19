"""Scheduled reminder jobs run by the standalone worker container (IST)."""

from __future__ import annotations

import logging
import os
from datetime import datetime, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.services.notifications import notify

logger = logging.getLogger("firstgear.jobs.reminders")
IST = ZoneInfo("Asia/Kolkata")


def create_worker_engine() -> AsyncEngine:
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        raise RuntimeError("DATABASE_URL is not set for worker.")
    return create_async_engine(database_url, pool_pre_ping=True)


async def _already_sent_today(
    db: AsyncSession,
    user_id: UUID | str,
    notif_type: str,
    message: str,
) -> bool:
    """Prevent duplicate notifications if a job runs more than once on the same IST day."""
    result = await db.execute(
        text(
            """
            SELECT 1
            FROM notifications
            WHERE user_id = :user_id
              AND type = :type
              AND message = :message
              AND (created_at AT TIME ZONE 'Asia/Kolkata')::date
                  = (NOW() AT TIME ZONE 'Asia/Kolkata')::date
            LIMIT 1
            """
        ),
        {
            "user_id": str(user_id),
            "type": notif_type,
            "message": message,
        },
    )
    return result.first() is not None


async def _send_once(
    db: AsyncSession,
    user_id: UUID | str,
    notif_type: str,
    message: str,
    channel: str = "whatsapp",
) -> bool:
    if await _already_sent_today(db, user_id, notif_type, message):
        return False
    await notify(
        db=db,
        user_id=user_id,
        notif_type=notif_type,
        message=message,
        channel=channel,
        commit=False,
    )
    return True


async def send_day_before_lesson_reminders(db: AsyncSession) -> int:
    """Job #1: Notify learners & parents about lessons scheduled for tomorrow (IST)."""
    tomorrow_ist = (datetime.now(IST).date() + timedelta(days=1)).isoformat()

    rows = (
        await db.execute(
            text(
                """
                SELECT
                    l.id AS lesson_id,
                    l.vehicle_kind,
                    l.home_pickup,
                    lower(l.slot) AT TIME ZONE 'Asia/Kolkata' AS start_ist,
                    upper(l.slot) AT TIME ZONE 'Asia/Kolkata' AS end_ist,
                    lr.full_name AS learner_name,
                    lr.user_id AS learner_user_id,
                    lr.parent_user_id AS parent_user_id,
                    i.full_name AS instructor_name,
                    v.reg_number AS vehicle_reg,
                    v.model AS vehicle_model
                FROM lessons l
                JOIN learners lr ON lr.id = l.learner_id
                JOIN instructors i ON i.id = l.instructor_id
                JOIN vehicles v ON v.id = l.vehicle_id
                WHERE l.status IN ('scheduled', 'reassigned')
                  AND (lower(l.slot) AT TIME ZONE 'Asia/Kolkata')::date
                      = ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + 1)
                ORDER BY lower(l.slot) ASC
                """
            )
        )
    ).mappings().all()

    sent = 0
    skipped = 0

    for row in rows:
        start_str = row["start_ist"].strftime("%I:%M %p")
        end_str = row["end_ist"].strftime("%I:%M %p")
        date_str = row["start_ist"].strftime("%d %b %Y")
        pickup_note = " (Home pickup enabled)" if row["home_pickup"] else ""
        details = (
            f"{date_str}, {start_str}–{end_str} IST | "
            f"Instructor: {row['instructor_name']} | "
            f"Vehicle: {row['vehicle_model']} ({row['vehicle_reg']}){pickup_note}"
        )

        if row["learner_user_id"] is not None:
            msg = f"Reminder: Your driving lesson is tomorrow — {details}."
            if await _send_once(db, row["learner_user_id"], "lesson_reminder", msg, channel="whatsapp"):
                sent += 1
            else:
                skipped += 1

        if row["parent_user_id"] is not None:
            msg = (
                f"Reminder: {row['learner_name']}'s driving lesson is tomorrow — "
                f"{details}."
            )
            if await _send_once(db, row["parent_user_id"], "lesson_reminder", msg, channel="whatsapp"):
                sent += 1
            else:
                skipped += 1

    await db.commit()
    logger.info(
        "Job day_before_lesson_reminders (target=%s): %d lessons found, %d sent, %d skipped (already sent today).",
        tomorrow_ist,
        len(rows),
        sent,
        skipped,
    )
    return sent


async def run_all_jobs(engine: AsyncEngine) -> dict[str, int]:
    """Run all registered reminder jobs once and return counts of created notifications."""
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    results: dict[str, int] = {}

    async with session_factory() as db:
        results["day_before_lesson_reminders"] = await send_day_before_lesson_reminders(db)

    return results
