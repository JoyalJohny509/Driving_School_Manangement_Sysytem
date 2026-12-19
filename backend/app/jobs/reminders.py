"""Scheduled reminder jobs run by the standalone worker container (IST)."""

from __future__ import annotations

import logging
import os
from datetime import datetime, timedelta
from decimal import Decimal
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


async def _get_staff_user_ids(db: AsyncSession, roles: tuple[str, ...]) -> list[UUID]:
    rows = (
        await db.execute(
            text(
                """
                SELECT DISTINCT u.id
                FROM users u
                JOIN user_roles ur ON ur.user_id = u.id
                JOIN roles r ON r.id = ur.role_id
                WHERE u.is_active = TRUE
                  AND r.name::text = ANY(:roles)
                """
            ),
            {"roles": list(roles)},
        )
    ).scalars().all()
    return list(rows)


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
                    lu.full_name AS learner_name,
                    lp.user_id AS learner_user_id,
                    NULL::uuid AS parent_user_id,
                    iu.full_name AS instructor_name,
                    v.reg_number AS vehicle_reg,
                    v.model AS vehicle_model
                FROM lessons l
                JOIN learner_profiles lp ON lp.user_id = l.learner_id
                JOIN users lu ON lu.id = lp.user_id
                JOIN instructor_profiles ip ON ip.user_id = l.instructor_id
                JOIN users iu ON iu.id = ip.user_id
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


async def send_vehicle_doc_expiry_alerts(db: AsyncSession, days_ahead: int = 15) -> int:
    """Job #2: Alert owner & office about vehicle documents expired or expiring within N days."""
    today_ist = datetime.now(IST).date()
    staff_ids = await _get_staff_user_ids(db, ("owner", "office"))

    rows = (
        await db.execute(
            text(
                """
                SELECT
                    v.reg_number,
                    v.model,
                    vd.doc_type,
                    vd.doc_number,
                    vd.expiry_date
                FROM vehicle_documents vd
                JOIN vehicles v ON v.id = vd.vehicle_id
                WHERE vd.expiry_date <= ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + CAST(:days_ahead AS integer))
                ORDER BY vd.expiry_date ASC
                """
            ),
            {"days_ahead": days_ahead},
        )
    ).mappings().all()

    sent = 0
    skipped = 0

    for row in rows:
        delta = (row["expiry_date"] - today_ist).days
        doc_label = str(row["doc_type"]).replace("_", " ").upper()
        if delta < 0:
            timing = f"expired {-delta} day(s) ago on {row['expiry_date'].strftime('%d %b %Y')}"
        elif delta == 0:
            timing = "expires TODAY"
        else:
            timing = f"expires in {delta} day(s) on {row['expiry_date'].strftime('%d %b %Y')}"

        msg = (
            f"Vehicle compliance alert: {row['model']} ({row['reg_number']}) — "
            f"{doc_label} {timing}."
        )
        for user_id in staff_ids:
            if await _send_once(db, user_id, "vehicle_doc_expiry", msg, channel="in_app"):
                sent += 1
            else:
                skipped += 1

    await db.commit()
    logger.info(
        "Job vehicle_doc_expiry_alerts (window=%dd): %d docs found, %d sent, %d skipped.",
        days_ahead,
        len(rows),
        sent,
        skipped,
    )
    return sent


async def send_ll_test_eligible_alerts(db: AsyncSession) -> int:
    """Job #3: Notify learners & office when the 30-day LL waiting period is complete."""
    office_ids = await _get_staff_user_ids(db, ("office",))

    rows = (
        await db.execute(
            text(
                """
                SELECT
                    lu.full_name AS learner_name,
                    lp.user_id AS learner_user_id,
                    lt.ll_number,
                    lt.earliest_test_date,
                    lt.ll_expiry_date
                FROM licence_tracking lt
                JOIN learner_profiles lp ON lp.user_id = lt.learner_id
                JOIN users lu ON lu.id = lp.user_id
                WHERE lt.stage IN ('ll_issued', 'waiting_30_days')
                  AND lt.earliest_test_date IS NOT NULL
                  AND lt.earliest_test_date <= (NOW() AT TIME ZONE 'Asia/Kolkata')::date
                ORDER BY lt.earliest_test_date ASC
                """
            )
        )
    ).mappings().all()

    sent = 0
    skipped = 0

    for row in rows:
        elig_str = row["earliest_test_date"].strftime("%d %b %Y")
        if row["learner_user_id"] is not None:
            msg = (
                f"Good news! You completed the 30-day Learner's Licence waiting period "
                f"(eligible since {elig_str}). You can now book your driving test."
            )
            if await _send_once(db, row["learner_user_id"], "ll_test_eligible", msg, channel="whatsapp"):
                sent += 1
            else:
                skipped += 1

    if rows and office_ids:
        preview = ", ".join(r["learner_name"] for r in rows[:5])
        more = f" (+{len(rows) - 5} more)" if len(rows) > 5 else ""
        office_msg = (
            f"RTO test eligibility: {len(rows)} learner(s) are now eligible to book a "
            f"driving test — {preview}{more}."
        )
        for user_id in office_ids:
            if await _send_once(db, user_id, "ll_test_eligible", office_msg, channel="in_app"):
                sent += 1
            else:
                skipped += 1

    await db.commit()
    logger.info(
        "Job ll_test_eligible_alerts: %d eligible learners found, %d sent, %d skipped.",
        len(rows),
        sent,
        skipped,
    )
    return sent


async def send_ll_expiry_warnings(db: AsyncSession, days_ahead: int = 30) -> int:
    """Job #4: Warn learners & office when a Learner's Licence expires within N days."""
    today_ist = datetime.now(IST).date()
    office_ids = await _get_staff_user_ids(db, ("office",))

    rows = (
        await db.execute(
            text(
                """
                SELECT
                    lu.full_name AS learner_name,
                    lp.user_id AS learner_user_id,
                    lt.ll_number,
                    lt.ll_expiry_date
                FROM licence_tracking lt
                JOIN learner_profiles lp ON lp.user_id = lt.learner_id
                JOIN users lu ON lu.id = lp.user_id
                WHERE lt.stage <> 'passed'
                  AND lt.ll_expiry_date IS NOT NULL
                  AND lt.ll_expiry_date <= ((NOW() AT TIME ZONE 'Asia/Kolkata')::date + CAST(:days_ahead AS integer))
                ORDER BY lt.ll_expiry_date ASC
                """
            ),
            {"days_ahead": days_ahead},
        )
    ).mappings().all()

    sent = 0
    skipped = 0

    for row in rows:
        delta = (row["ll_expiry_date"] - today_ist).days
        exp_str = row["ll_expiry_date"].strftime("%d %b %Y")
        status = f"expired {-delta} day(s) ago ({exp_str})" if delta < 0 else f"expires on {exp_str} ({delta} day(s) left)"
        if row["learner_user_id"] is not None:
            msg = (
                f"Action needed: Your Learner's Licence {row['ll_number'] or ''} {status}. "
                f"Please schedule your driving test or renewal soon."
            ).replace("  ", " ")
            if await _send_once(db, row["learner_user_id"], "ll_expiry_warning", msg, channel="whatsapp"):
                sent += 1
            else:
                skipped += 1

    if rows and office_ids:
        preview = ", ".join(r["learner_name"] for r in rows[:5])
        more = f" (+{len(rows) - 5} more)" if len(rows) > 5 else ""
        office_msg = (
            f"LL expiry warning: {len(rows)} learner(s) have Learner's Licences "
            f"expired or expiring within {days_ahead} days — {preview}{more}."
        )
        for user_id in office_ids:
            if await _send_once(db, user_id, "ll_expiry_warning", office_msg, channel="in_app"):
                sent += 1
            else:
                skipped += 1

    await db.commit()
    logger.info(
        "Job ll_expiry_warnings (window=%dd): %d learners found, %d sent, %d skipped.",
        days_ahead,
        len(rows),
        sent,
        skipped,
    )
    return sent


async def send_overdue_payment_reminders(db: AsyncSession) -> int:
    """Job #5: Remind learners with outstanding dues and send a summary to office staff."""
    office_ids = await _get_staff_user_ids(db, ("office",))

    rows = (
        await db.execute(
            text(
                """
                SELECT
                    d.learner_id,
                    d.full_name AS learner_name,
                    d.course_name,
                    d.outstanding_due,
                    d.learner_id AS learner_user_id
                FROM v_outstanding_dues d
                WHERE d.outstanding_due > 0
                ORDER BY d.outstanding_due DESC
                """
            )
        )
    ).mappings().all()

    sent = 0
    skipped = 0
    total_due = Decimal("0.00")

    for row in rows:
        due = Decimal(str(row["outstanding_due"]))
        total_due += due
        if row["learner_user_id"] is not None:
            msg = (
                f"Payment reminder: ₹{due:,.2f} is pending for your {row['course_name']} "
                f"enrollment. Please clear the balance before your driving test."
            )
            if await _send_once(db, row["learner_user_id"], "payment_overdue", msg, channel="whatsapp"):
                sent += 1
            else:
                skipped += 1

    if rows and office_ids:
        office_msg = (
            f"Outstanding dues summary: {len(rows)} enrollment(s) owe a total of "
            f"₹{total_due:,.2f}. Check Payments & Dues for follow-up."
        )
        for user_id in office_ids:
            if await _send_once(db, user_id, "payment_overdue", office_msg, channel="in_app"):
                sent += 1
            else:
                skipped += 1

    await db.commit()
    logger.info(
        "Job overdue_payment_reminders: %d overdue enrollments (₹%.2f total), %d sent, %d skipped.",
        len(rows),
        total_due,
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
        results["vehicle_doc_expiry_alerts"] = await send_vehicle_doc_expiry_alerts(db)
        results["ll_test_eligible_alerts"] = await send_ll_test_eligible_alerts(db)
        results["ll_expiry_warnings"] = await send_ll_expiry_warnings(db)
        results["overdue_payment_reminders"] = await send_overdue_payment_reminders(db)

    return results
