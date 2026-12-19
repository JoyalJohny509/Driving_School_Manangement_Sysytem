from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user, require_role
from app.services.pdf import render_dashboard_pdf

router = APIRouter(tags=["Dashboard"])
IST = ZoneInfo("Asia/Kolkata")


@router.get("/dashboard")
async def get_dashboard(
    target_date: date | None = Query(None, alias="date", description="IST date (YYYY-MM-DD), defaults to today"),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    today_ist = target_date or datetime.now(IST).date()
    day_start = datetime.combine(today_ist, time(0, 0), tzinfo=IST)
    day_end = day_start + timedelta(days=1)
    month_start = datetime.combine(today_ist.replace(day=1), time(0, 0), tzinfo=IST)
    doc_cutoff = today_ist + timedelta(days=30)

    # 1. Learners, Enrollments & Leads
    people = (
        await db.execute(
            text(
                """
                SELECT
                    (SELECT COUNT(*) FROM learners) AS total_learners,
                    (SELECT COUNT(*) FROM enrollments WHERE status = 'active') AS active_enrollments,
                    (SELECT COUNT(*) FROM leads) AS total_leads
                """
            )
        )
    ).mappings().one()

    # 2. Today's Lessons (IST)
    lessons_today = (
        await db.execute(
            text(
                """
                SELECT
                    COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE status IN ('scheduled', 'reassigned')) AS upcoming,
                    COUNT(*) FILTER (WHERE status = 'completed') AS completed,
                    COUNT(*) FILTER (WHERE status NOT IN ('scheduled', 'reassigned', 'completed')) AS cancelled_or_other
                FROM lessons
                WHERE slot && tstzrange(:day_start, :day_end, '[)')
                """
            ),
            {"day_start": day_start, "day_end": day_end},
        )
    ).mappings().one()

    # 3. Fleet & Instructors
    fleet = (
        await db.execute(
            text(
                """
                SELECT
                    (SELECT COUNT(*) FROM vehicles) AS total_vehicles,
                    (SELECT COUNT(*) FROM vehicles WHERE is_available = true) AS available_vehicles,
                    (SELECT COUNT(*) FROM instructors) AS total_instructors,
                    (SELECT COUNT(*) FROM instructors WHERE is_available = true) AS available_instructors,
                    (SELECT COUNT(*) FROM vehicle_documents WHERE expiry_date <= :doc_cutoff) AS expiring_docs_30d
                """
            ),
            {"doc_cutoff": doc_cutoff},
        )
    ).mappings().one()

    # 4. Revenue & Pending Payments
    revenue = (
        await db.execute(
            text(
                """
                SELECT
                    COALESCE(SUM(amount) FILTER (WHERE status = 'paid' AND paid_at >= :month_start), 0) AS mtd_revenue,
                    COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0) AS total_revenue,
                    COALESCE(SUM(amount) FILTER (WHERE status = 'pending'), 0) AS pending_amount,
                    COUNT(*) FILTER (WHERE status = 'pending') AS pending_count
                FROM payments
                """
            ),
            {"month_start": month_start},
        )
    ).mappings().one()

    # 5. Fines & Licence Pipeline
    ops = (
        await db.execute(
            text(
                """
                SELECT
                    (SELECT COUNT(*) FROM fines) AS total_fines,
                    (SELECT COALESCE(SUM(amount), 0) FROM fines) AS total_fines_amount,
                    (SELECT COUNT(*) FROM licence_tracking WHERE stage = 'test_booked') AS tests_booked,
                    (SELECT COUNT(*) FROM licence_tracking WHERE stage = 'passed') AS licences_passed
                """
            )
        )
    ).mappings().one()

    return {
        "date": today_ist.isoformat(),
        "people": {
            "total_learners": people["total_learners"],
            "active_enrollments": people["active_enrollments"],
            "total_leads": people["total_leads"],
        },
        "lessons_today": {
            "total": lessons_today["total"],
            "upcoming": lessons_today["upcoming"],
            "completed": lessons_today["completed"],
            "cancelled_or_other": lessons_today["cancelled_or_other"],
        },
        "fleet": {
            "total_vehicles": fleet["total_vehicles"],
            "available_vehicles": fleet["available_vehicles"],
            "total_instructors": fleet["total_instructors"],
            "available_instructors": fleet["available_instructors"],
            "expiring_docs_30d": fleet["expiring_docs_30d"],
        },
        "billing": {
            "mtd_revenue": float(revenue["mtd_revenue"]),
            "total_revenue": float(revenue["total_revenue"]),
            "pending_amount": float(revenue["pending_amount"]),
            "pending_count": revenue["pending_count"],
        },
        "operations": {
            "total_fines": ops["total_fines"],
            "total_fines_amount": float(ops["total_fines_amount"]),
            "tests_booked": ops["tests_booked"],
            "licences_passed": ops["licences_passed"],
        },
    }


@router.get("/dashboard/pdf")
async def export_dashboard_pdf(
    period_label: str = Query("All Time", description="Label displayed on the exported report"),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    data = {
        "period_label": period_label,
        "income_per_course": [
            dict(r)
            for r in (await db.execute(text("SELECT * FROM v_income_per_course"))).mappings().all()
        ],
        "income_per_payment_mode": [
            dict(r)
            for r in (await db.execute(text("SELECT * FROM v_income_per_payment_mode"))).mappings().all()
        ],
        "outstanding_dues": [
            dict(r)
            for r in (await db.execute(text("SELECT * FROM v_outstanding_dues"))).mappings().all()
        ],
        "cost_per_vehicle": [
            dict(r)
            for r in (await db.execute(text("SELECT * FROM v_cost_per_vehicle"))).mappings().all()
        ],
        "conversion_rate": dict(
            (await db.execute(text("SELECT * FROM v_conversion_rate"))).mappings().one()
        ),
        "first_attempt_pass_rate": dict(
            (await db.execute(text("SELECT * FROM v_first_attempt_pass_rate"))).mappings().one()
        ),
    }
    pdf_bytes = render_dashboard_pdf(data)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'inline; filename="owner_dashboard_report.pdf"'},
    )


@router.get("/dashboard/payroll")
async def get_instructor_payroll(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_role("owner", "office")),
):
    rows = (
        await db.execute(
            text(
                """
                SELECT
                    i.id AS instructor_id,
                    i.full_name,
                    i.gender,
                    i.hourly_rate,
                    COUNT(l.id) FILTER (WHERE l.status = 'completed') AS completed_lessons,
                    COALESCE(
                        ROUND(
                            SUM(
                                CASE WHEN l.status = 'completed'
                                     THEN EXTRACT(EPOCH FROM (upper(l.slot) - lower(l.slot))) / 3600.0
                                     ELSE 0
                                END
                            )::numeric,
                            2
                        ),
                        0
                    ) AS hours_taught
                FROM instructors i
                LEFT JOIN lessons l ON l.instructor_id = i.id
                GROUP BY i.id, i.full_name, i.gender, i.hourly_rate
                ORDER BY hours_taught DESC, i.full_name ASC
                """
            )
        )
    ).mappings().all()

    items = []
    total_payout = 0.0
    total_hours = 0.0
    for r in rows:
        hours = float(r["hours_taught"])
        rate = float(r["hourly_rate"])
        payout = round(hours * rate, 2)
        total_hours += hours
        total_payout += payout
        items.append(
            {
                "instructor_id": str(r["instructor_id"]),
                "full_name": r["full_name"],
                "gender": r["gender"],
                "completed_lessons": int(r["completed_lessons"]),
                "hours_taught": hours,
                "hourly_rate": rate,
                "payout_amount": payout,
            }
        )

    return {
        "count": len(items),
        "total_hours": round(total_hours, 2),
        "total_payout": round(total_payout, 2),
        "items": items,
    }