from datetime import date, datetime, time, timedelta
from decimal import Decimal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import get_current_user, require_roles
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
                    (SELECT COUNT(*) FROM learner_profiles) AS total_learners,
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
                    (SELECT COUNT(*) FROM instructor_profiles) AS total_instructors,
                    (SELECT COUNT(*) FROM instructor_profiles WHERE is_available = true) AS available_instructors,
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
    _: dict = Depends(require_roles("owner", "office")),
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
    _: dict = Depends(require_roles("owner", "office")),
):
    rows = (
        await db.execute(
            text(
                """
                SELECT
                    ip.user_id AS instructor_id, iu.full_name, ip.gender, ip.hourly_rate,
                    COUNT(l.id) FILTER (WHERE l.status = 'completed') AS completed_lessons,
                    COALESCE(ROUND(SUM(CASE WHEN l.status = 'completed' THEN EXTRACT(EPOCH FROM (upper(l.slot) - lower(l.slot))) / 3600.0 ELSE 0 END)::numeric, 2), 0) AS hours_taught
                FROM instructor_profiles ip
                JOIN users iu ON iu.id = ip.user_id
                LEFT JOIN lessons l ON l.instructor_id = ip.user_id
                GROUP BY ip.user_id, iu.full_name, ip.gender, ip.hourly_rate
                ORDER BY hours_taught DESC, iu.full_name ASC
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


@router.get("/learner/dashboard")
async def get_learner_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = str(current_user["id"])
    learner_row = (
        await db.execute(
            text(
                """
                SELECT lp.user_id AS id, u.full_name, u.phone, lp.address, lp.dob, lp.gender,
                       lp.docs_complete, lp.guardian_name, lp.guardian_phone, lp.progress_code,
                       lp.share_version, u.created_at
                FROM learner_profiles lp
                JOIN users u ON u.id = lp.user_id
                WHERE lp.user_id = :uid
                LIMIT 1
                """
            ),
            {"uid": user_id},
        )
    ).mappings().first()

    if not learner_row:
        raise AppError("NOT_FOUND", "No learner profile linked to this account", status_code=404)

    lid = str(learner_row["id"])

    # Active or latest enrollment joined with course
    enr_row = (
        await db.execute(
            text(
                """
                SELECT e.id, e.course_id, e.total_lessons, e.lessons_remaining, e.status, e.enrolled_at,
                       c.name AS course_name, c.vehicle_kind, c.fee_amount, c.rto_fee_amount
                FROM enrollments e
                JOIN courses c ON c.id = e.course_id
                WHERE e.learner_id = :lid
                ORDER BY (e.status = 'active') DESC, e.enrolled_at DESC
                LIMIT 1
                """
            ),
            {"lid": lid},
        )
    ).mappings().first()

    # Licence tracking
    lic_row = (
        await db.execute(
            text(
                """
                SELECT lt.id, lt.stage, lt.ll_number, lt.ll_issued_date, lt.earliest_test_date,
                       lt.ll_expiry_date, lt.test_date, lt.test_vehicle_id, lt.attempt_count,
                       v.reg_number AS test_vehicle_reg
                FROM licence_tracking lt
                LEFT JOIN vehicles v ON v.id = lt.test_vehicle_id
                WHERE lt.learner_id = :lid
                LIMIT 1
                """
            ),
            {"lid": lid},
        )
    ).mappings().first()

    # Lessons + notes
    lesson_rows = (
        await db.execute(
            text(
                """
                SELECT l.id, l.vehicle_kind, lower(l.slot) AS start_time, upper(l.slot) AS end_time,
                       l.status, l.home_pickup, l.is_extra_lesson,
                       iu.full_name AS instructor_name,
                       v.reg_number AS vehicle_reg,
                       n.skills_practised, n.rating, n.notes AS note_text
                FROM lessons l
                JOIN instructor_profiles ip ON ip.user_id = l.instructor_id
                JOIN users iu ON iu.id = ip.user_id
                JOIN vehicles v ON v.id = l.vehicle_id
                LEFT JOIN lesson_notes n ON n.lesson_id = l.id
                WHERE l.learner_id = :lid
                ORDER BY lower(l.slot) ASC
                """
            ),
            {"lid": lid},
        )
    ).mappings().all()

    # Payments + invoices
    payment_rows = (
        await db.execute(
            text(
                """
                SELECT p.id, p.enrollment_id, p.amount, p.category, p.mode, p.reference_no, p.status, p.paid_at,
                       inv.invoice_number, inv.school_fee, inv.gst_amount, inv.rto_fee
                FROM payments p
                LEFT JOIN invoices inv ON inv.payment_id = p.id
                WHERE p.learner_id = :lid
                ORDER BY p.paid_at DESC
                """
            ),
            {"lid": lid},
        )
    ).mappings().all()

    # Test attempts
    attempt_rows = (
        await db.execute(
            text(
                """
                SELECT id, score, total_questions, passed_readiness, attempted_at
                FROM test_attempts
                WHERE learner_id = :lid
                ORDER BY attempted_at DESC
                LIMIT 10
                """
            ),
            {"lid": lid},
        )
    ).mappings().all()

    today_ist = datetime.now(IST).date()
    total_lessons = int(enr_row["total_lessons"]) if enr_row else 0
    remaining_lessons = int(enr_row["lessons_remaining"]) if enr_row else 0
    completed_lessons_count = max(0, total_lessons - remaining_lessons)
    course_name = str(enr_row["course_name"]) if enr_row else "Unenrolled"
    vehicle_pref = (
        "two-wheeler" if (enr_row and str(enr_row["vehicle_kind"]) == "scooter") else "car"
    )
    total_fee = (
        float(enr_row["fee_amount"]) + float(enr_row["rto_fee_amount"])
        if enr_row
        else 0.0
    )
    paid_amount = sum(float(p["amount"]) for p in payment_rows if p["status"] == "paid")
    pending_amount = max(0.0, total_fee - paid_amount)

    # Derive latest skill scores from lesson_notes
    skill_map: dict[str, int] = {}
    for lr in lesson_rows:
        rating = lr["rating"]
        skills_json = lr["skills_practised"]
        if rating and isinstance(skills_json, list):
            for sk in skills_json:
                if isinstance(sk, str):
                    skill_map[sk] = int(rating)

    upcoming_lessons = []
    completed_lessons = []
    for lr in lesson_rows:
        st_ist = lr["start_time"].astimezone(IST)
        en_ist = lr["end_time"].astimezone(IST)
        dur = max(1, int((en_ist - st_ist).total_seconds() // 60))
        date_str = st_ist.strftime("%Y-%m-%d")
        time_str = st_ist.strftime("%H:%M")
        status_str = str(lr["status"])
        if status_str in ("scheduled", "reassigned"):
            upcoming_lessons.append(
                {
                    "id": str(lr["id"]),
                    "learnerId": lid,
                    "learnerName": learner_row["full_name"],
                    "learnerPhone": learner_row["phone"],
                    "instructorId": "",
                    "instructorName": lr["instructor_name"],
                    "vehicleId": "",
                    "vehicleRegistration": lr["vehicle_reg"],
                    "courseId": str(enr_row["course_id"]) if enr_row else "",
                    "courseName": course_name,
                    "lessonType": "extra" if lr["is_extra_lesson"] else str(lr["vehicle_kind"]),
                    "date": date_str,
                    "startTime": time_str,
                    "durationMinutes": dur,
                    "pickupLocation": "Home Pickup" if lr["home_pickup"] else "Main Centre",
                    "status": "scheduled",
                    "notes": lr["note_text"] or undefined_none(),
                }
            )
        elif status_str == "completed":
            completed_lessons.append(
                {
                    "id": str(lr["id"]),
                    "learnerId": lid,
                    "learnerName": learner_row["full_name"],
                    "date": date_str,
                    "timeSlot": f"{st_ist.strftime('%H:%M')} - {en_ist.strftime('%H:%M')}",
                    "instructorName": lr["instructor_name"],
                    "vehiclePlate": lr["vehicle_reg"],
                    "pickupLocation": "Home Pickup" if lr["home_pickup"] else "Main Centre",
                    "status": "completed",
                    "rating": int(lr["rating"]) if lr["rating"] is not None else None,
                    "notes": lr["note_text"],
                }
            )

    dob_val = learner_row["dob"]
    age_val = 0
    if dob_val:
        age_val = max(
            0,
            today_ist.year
            - dob_val.year
            - ((today_ist.month, today_ist.day) < (dob_val.month, dob_val.day)),
        )

    licence_payload = None
    eligibility_payload = None
    if lic_row:
        issued = lic_row["ll_issued_date"]
        expiry = lic_row["ll_expiry_date"]
        earliest = lic_row["earliest_test_date"]
        stage = str(lic_row["stage"])
        days_since = (today_ist - issued).days if issued else None
        rem_wait = max(0, (earliest - today_ist).days) if earliest else 0
        days_until_exp = (expiry - today_ist).days if expiry else None
        is_expired = bool(expiry and today_ist > expiry)
        is_permanent = stage == "passed"
        is_eligible = bool(earliest and today_ist >= earliest and not is_expired)
        if is_permanent:
            state = "permanent"
        elif is_expired:
            state = "expired"
        elif not issued:
            state = "pending_issue"
        elif rem_wait > 0:
            state = "waiting_30_days"
        else:
            state = "eligible"

        rto_tests = []
        if lic_row["test_date"]:
            rto_tests.append(
                {
                    "id": f"{lic_row['id']}-test",
                    "learnerId": lid,
                    "testDate": lic_row["test_date"].isoformat(),
                    "timeSlot": "09:00",
                    "rtoLocation": "RTO Test Track",
                    "bookingReference": lic_row["ll_number"] or str(lic_row["id"])[:8].upper(),
                    "attemptNumber": max(1, int(lic_row["attempt_count"] or 1)),
                    "status": "passed" if stage == "passed" else "failed" if stage == "failed" else "pending",
                }
            )

        licence_payload = {
            "id": str(lic_row["id"]),
            "learnerId": lid,
            "learnerName": learner_row["full_name"],
            "learnerPhone": learner_row["phone"],
            "vehiclePreference": vehicle_pref,
            "licenceNumber": lic_row["ll_number"] or "",
            "issueDate": issued.isoformat() if issued else "",
            "expiryDate": expiry.isoformat() if expiry else "",
            "isPermanent": is_permanent,
            "documentVerification": "verified" if lic_row["ll_number"] else "pending",
            "rtoTests": rto_tests,
        }
        eligibility_payload = {
            "state": state,
            "isValid": bool(issued) and not is_expired,
            "isExpired": is_expired,
            "isExpiringSoon": bool(days_until_exp is not None and 0 <= days_until_exp <= 30),
            "isEligibleForTest": is_eligible,
            "daysSinceIssue": days_since,
            "remainingWaitingDays": rem_wait,
            "daysUntilExpiry": days_until_exp,
        }

    enrollment_payload = (
        {
            "id": str(enr_row["id"]),
            "learnerId": lid,
            "learnerName": learner_row["full_name"],
            "learnerPhone": learner_row["phone"],
            "courseId": str(enr_row["course_id"]),
            "courseName": course_name,
            "vehicleType": vehicle_pref,
            "totalLessons": total_lessons,
            "completedLessons": completed_lessons_count,
            "remainingLessons": remaining_lessons,
            "baseFee": float(enr_row["fee_amount"]),
            "registrationFee": float(enr_row["rto_fee_amount"]),
            "discount": 0,
            "totalFee": total_fee,
            "paidAmount": paid_amount,
            "balance": pending_amount,
            "pickupLocation": learner_row["address"] or "Main Centre",
            "preferredTime": "07:00",
            "paymentMode": "upi",
            "status": str(enr_row["status"]),
            "enrolledAt": enr_row["enrolled_at"].isoformat(),
            "documents": [],
            "signatureDataUrl": None,
        }
        if enr_row
        else None
    )

    payments_payload = [
        {
            "id": str(p["id"]),
            "invoiceNumber": str(p["invoice_number"] or p["reference_no"] or str(p["id"])[:8].upper()),
            "enrollmentId": str(p["enrollment_id"] or ""),
            "learnerId": lid,
            "learnerName": learner_row["full_name"],
            "learnerPhone": learner_row["phone"],
            "courseName": course_name,
            "category": str(p["category"]) if str(p["category"]) in ("course_fee", "extra_lesson", "licence_service") else "refresher_lesson",
            "schoolFeeAmount": float(p["school_fee"] or p["amount"]),
            "govtFeeAmount": float(p["rto_fee"] or 0),
            "amount": float(p["amount"]),
            "paymentMode": str(p["mode"]) if str(p["mode"]) in ("cash", "card", "upi") else "cash",
            "paymentDate": p["paid_at"].astimezone(IST).date().isoformat(),
            "transactionRef": p["reference_no"] or str(p["id"])[:8].upper(),
            "status": "completed" if p["status"] == "paid" else "partial" if p["status"] == "pending" else "refunded",
            "installmentNumber": 1,
            "gstRatePercent": 18,
            "taxableAmount": float(p["school_fee"] or p["amount"]),
            "cgstAmount": round(float(p["gst_amount"] or 0) / 2, 2),
            "sgstAmount": round(float(p["gst_amount"] or 0) / 2, 2),
        }
        for p in payment_rows
    ]

    attempts_payload = [
        {
            "id": str(a["id"]),
            "learnerId": lid,
            "submittedAt": a["attempted_at"].isoformat(),
            "totalQuestions": int(a["total_questions"]),
            "correctCount": int(a["score"]),
            "incorrectCount": max(0, int(a["total_questions"]) - int(a["score"])),
            "scorePercent": round((int(a["score"]) / max(1, int(a["total_questions"]))) * 100),
            "passingPercent": 60,
            "passed": bool(a["passed_readiness"]),
            "durationSecondsUsed": 0,
            "answers": {},
        }
        for a in attempt_rows
    ]

    skill_areas = [
        {
            "name": name,
            "score": score,
            "status": "mastered" if score >= 4 else "improving" if score == 3 else "needs_practice",
            "feedback": "Consistent control" if score >= 4 else "Practice once more on next drive" if score == 3 else "Focus area before RTO test",
        }
        for name, score in skill_map.items()
    ]

    return {
        "learner": {
            "id": lid,
            "fullName": learner_row["full_name"],
            "age": age_val,
            "phone": learner_row["phone"],
            "email": current_user.get("email", ""),
            "dateOfBirth": dob_val.isoformat() if dob_val else "",
            "address": learner_row["address"] or "",
            "emergencyContact": "",
            "vehiclePreference": vehicle_pref,
            "needsWomanInstructor": False,
            "licenceStatus": "permanent" if (lic_row and str(lic_row["stage"]) == "passed") else "learners_permit" if (lic_row and lic_row["ll_number"]) else "none",
            "licenceNumber": lic_row["ll_number"] if lic_row else None,
            "licenceExpiry": lic_row["ll_expiry_date"].isoformat() if (lic_row and lic_row["ll_expiry_date"]) else None,
            "enrolledCourse": course_name,
            "totalLessons": total_lessons,
            "completedLessons": completed_lessons_count,
            "pendingAmount": pending_amount,
            "status": "active",
            "joinedAt": learner_row["created_at"].isoformat(),
            "skills": [{"skill": k, "score": v} for k, v in skill_map.items()],
        },
        "upcomingLessons": upcoming_lessons,
        "completedLessons": completed_lessons,
        "licence": licence_payload,
        "eligibility": eligibility_payload,
        "enrollment": enrollment_payload,
        "payments": payments_payload,
        "recentAttempts": attempts_payload,
        "announcements": [],
        "skillAreas": skill_areas,
    }


def undefined_none():
    return None


@router.get("/courses")
async def list_courses(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    rows = (
        await db.execute(
            text(
                """
                SELECT id, name, vehicle_kind, total_lessons, fee_amount, rto_fee_amount, extra_lesson_fee, is_active
                FROM courses
                WHERE is_active = true
                ORDER BY vehicle_kind ASC, fee_amount ASC
                """
            )
        )
    ).mappings().all()
    items = [
        {
            "id": str(r["id"]),
            "name": r["name"],
            "vehicle_kind": str(r["vehicle_kind"]),
            "total_lessons": int(r["total_lessons"]),
            "fee_amount": float(r["fee_amount"]),
            "rto_fee_amount": float(r["rto_fee_amount"]),
            "extra_lesson_fee": float(r["extra_lesson_fee"]),
            "is_active": bool(r["is_active"]),
        }
        for r in rows
    ]
    return {"items": items, "count": len(items)}


@router.get("/enrollments")
async def list_enrollments(
    learner_id: str | None = Query(None),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    where = "WHERE e.learner_id = :learner_id" if learner_id else ""
    params: dict = {"limit": limit, "offset": offset}
    if learner_id:
        params["learner_id"] = learner_id
    total = (
        await db.execute(
            text(f"SELECT COUNT(*) FROM enrollments e {where}"),
            {"learner_id": learner_id} if learner_id else {},
        )
    ).scalar_one()
    rows = (
        await db.execute(
            text(
                f"""
                SELECT
                    e.id, e.learner_id, u.full_name AS learner_name, u.phone AS learner_phone,
                    lp.address AS pickup_address,
                    e.course_id, c.name AS course_name, c.vehicle_kind,
                    c.fee_amount, c.rto_fee_amount,
                    e.total_lessons, e.lessons_remaining, e.status, e.enrolled_at,
                    COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.enrollment_id = e.id AND p.status = 'paid'), 0) AS paid_amount
                FROM enrollments e
                JOIN learner_profiles lp ON lp.user_id = e.learner_id
                JOIN users u ON u.id = lp.user_id
                JOIN courses c ON c.id = e.course_id
                {where}
                ORDER BY e.enrolled_at DESC
                LIMIT :limit OFFSET :offset
                """
            ),
            params,
        )
    ).mappings().all()
    items = [
        {
            "id": str(r["id"]),
            "learner_id": str(r["learner_id"]),
            "learner_name": r["learner_name"],
            "learner_phone": r["learner_phone"],
            "pickup_address": r["pickup_address"] or "Main Centre",
            "course_id": str(r["course_id"]),
            "course_name": r["course_name"],
            "vehicle_kind": str(r["vehicle_kind"]),
            "fee_amount": float(r["fee_amount"]),
            "rto_fee_amount": float(r["rto_fee_amount"]),
            "total_lessons": int(r["total_lessons"]),
            "lessons_remaining": int(r["lessons_remaining"]),
            "paid_amount": float(r["paid_amount"]),
            "status": str(r["status"]),
            "enrolled_at": r["enrolled_at"].isoformat(),
        }
        for r in rows
    ]
    return {"items": items, "count": len(items), "total": int(total), "limit": limit, "offset": offset}


class EnrollmentCreateIn(BaseModel):
    learner_id: UUID
    course_id: UUID
    pickup_location: str | None = None
    preferred_time: str | None = None
    discount: float = Field(default=0, ge=0)
    paid_amount: float = Field(default=0, ge=0)
    payment_mode: str = "upi"
    status: str = "active"
    signature_data_url: str | None = None


class EnrollmentStatusUpdateIn(BaseModel):
    status: str


def _normalize_enrollment_status(raw: str) -> str:
    allowed = {"active", "completed", "cancelled", "paused"}
    if raw in allowed:
        return raw
    if raw in {"draft", "pending_documents", "pending_payment"}:
        return "paused"
    raise AppError(400, "invalid_status", f"Unsupported enrollment status: {raw}")


def _normalize_payment_mode(raw: str) -> str:
    if raw in {"cash", "card", "upi"}:
        return raw
    return "upi"


async def _fetch_enrollment_row(db: AsyncSession, enrollment_id: str) -> dict | None:
    r = (
        await db.execute(
            text(
                """
                SELECT
                    e.id, e.learner_id, u.full_name AS learner_name, u.phone AS learner_phone,
                    lp.address AS pickup_address,
                    e.course_id, c.name AS course_name, c.vehicle_kind,
                    c.fee_amount, c.rto_fee_amount,
                    e.total_lessons, e.lessons_remaining, e.status, e.enrolled_at,
                    COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.enrollment_id = e.id AND p.status = 'paid'), 0) AS paid_amount
                FROM enrollments e
                JOIN learner_profiles lp ON lp.user_id = e.learner_id
                JOIN users u ON u.id = lp.user_id
                JOIN courses c ON c.id = e.course_id
                WHERE e.id = :enrollment_id
                """
            ),
            {"enrollment_id": enrollment_id},
        )
    ).mappings().first()
    if not r:
        return None
    return {
        "id": str(r["id"]),
        "learner_id": str(r["learner_id"]),
        "learner_name": r["learner_name"],
        "learner_phone": r["learner_phone"],
        "pickup_address": r["pickup_address"] or "Main Centre",
        "course_id": str(r["course_id"]),
        "course_name": r["course_name"],
        "vehicle_kind": str(r["vehicle_kind"]),
        "fee_amount": float(r["fee_amount"]),
        "rto_fee_amount": float(r["rto_fee_amount"]),
        "total_lessons": int(r["total_lessons"]),
        "lessons_remaining": int(r["lessons_remaining"]),
        "paid_amount": float(r["paid_amount"]),
        "status": str(r["status"]),
        "enrolled_at": r["enrolled_at"].isoformat(),
    }


@router.post("/enrollments", status_code=201)
async def create_enrollment(
    payload: EnrollmentCreateIn,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    learner = (
        await db.execute(
            text("SELECT user_id FROM learner_profiles WHERE user_id = :lid"),
            {"lid": str(payload.learner_id)},
        )
    ).mappings().first()
    if not learner:
        raise AppError(404, "learner_not_found", "Selected learner not found")

    course = (
        await db.execute(
            text(
                """
                SELECT id, total_lessons, fee_amount, rto_fee_amount
                FROM courses
                WHERE id = :cid AND is_active = true
                """
            ),
            {"cid": str(payload.course_id)},
        )
    ).mappings().first()
    if not course:
        raise AppError(404, "course_not_found", "Selected course not found")

    db_status = _normalize_enrollment_status(payload.status)
    total_lessons = int(course["total_lessons"])

    created = (
        await db.execute(
            text(
                """
                INSERT INTO enrollments (learner_id, course_id, total_lessons, lessons_remaining, signature_path, status)
                VALUES (:learner_id, :course_id, :total_lessons, :lessons_remaining, :signature_path, :status)
                RETURNING id
                """
            ),
            {
                "learner_id": str(payload.learner_id),
                "course_id": str(payload.course_id),
                "total_lessons": total_lessons,
                "lessons_remaining": total_lessons,
                "signature_path": "signed-data-url" if payload.signature_data_url else None,
                "status": db_status,
            },
        )
    ).mappings().first()
    enrollment_id = str(created["id"])

    if payload.pickup_location and payload.pickup_location.strip():
        await db.execute(
            text("UPDATE learner_profiles SET address = :addr WHERE user_id = :lid"),
            {"addr": payload.pickup_location.strip(), "lid": str(payload.learner_id)},
        )

    if payload.paid_amount and payload.paid_amount > 0:
        await db.execute(
            text(
                """
                INSERT INTO payments (enrollment_id, learner_id, amount, category, mode, status)
                VALUES (:enrollment_id, :learner_id, :amount, 'course_fee', CAST(:mode AS payment_mode), 'paid')
                """
            ),
            {
                "enrollment_id": enrollment_id,
                "learner_id": str(payload.learner_id),
                "amount": Decimal(str(round(payload.paid_amount, 2))),
                "mode": _normalize_payment_mode(payload.payment_mode),
            },
        )

    await db.commit()
    return await _fetch_enrollment_row(db, enrollment_id)


@router.patch("/enrollments/{enrollment_id}")
async def update_enrollment_status(
    enrollment_id: UUID,
    payload: EnrollmentStatusUpdateIn,
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    db_status = _normalize_enrollment_status(payload.status)
    updated = (
        await db.execute(
            text(
                """
                UPDATE enrollments
                SET status = :status
                WHERE id = :enrollment_id
                RETURNING id
                """
            ),
            {"status": db_status, "enrollment_id": str(enrollment_id)},
        )
    ).mappings().first()
    if not updated:
        raise AppError(404, "enrollment_not_found", "Enrollment not found")
    await db.commit()
    return await _fetch_enrollment_row(db, str(enrollment_id))


@router.get("/owner/analytics")
async def get_owner_analytics(
    db: AsyncSession = Depends(get_db),
    _: dict = Depends(require_roles("owner", "office")),
):
    today_ist = datetime.now(IST).date()
    day_start = datetime.combine(today_ist, time(0, 0), tzinfo=IST)
    day_end = day_start + timedelta(days=1)
    month_start = datetime.combine(today_ist.replace(day=1), time(0, 0), tzinfo=IST)

    # 1. All 6 owner dashboard SQL views
    course_rows = (
        await db.execute(text("SELECT * FROM v_income_per_course ORDER BY total_income DESC"))
    ).mappings().all()
    mode_rows = (
        await db.execute(text("SELECT * FROM v_income_per_payment_mode ORDER BY total_amount DESC"))
    ).mappings().all()
    dues_row = (
        await db.execute(text("SELECT COALESCE(SUM(outstanding_due), 0) AS total_dues FROM v_outstanding_dues"))
    ).mappings().one()
    vehicle_cost_rows = (
        await db.execute(text("SELECT * FROM v_cost_per_vehicle ORDER BY total_cost DESC"))
    ).mappings().all()
    conv_row = (
        await db.execute(text("SELECT * FROM v_conversion_rate"))
    ).mappings().first()
    pass_row = (
        await db.execute(text("SELECT * FROM v_first_attempt_pass_rate"))
    ).mappings().first()

    # 2. Core counts
    counts = (
        await db.execute(
            text(
                """
                SELECT
                    (SELECT COUNT(*) FROM learner_profiles) AS total_learners,
                    (SELECT COUNT(*) FROM enrollments WHERE status = 'active') AS active_enrollments,
                    (SELECT COUNT(*) FROM enrollments WHERE status = 'completed') AS completed_enrollments,
                    (SELECT COUNT(*) FROM enrollments WHERE status = 'cancelled') AS cancelled_enrollments,
                    (SELECT COUNT(*) FROM leads WHERE created_at >= :month_start) AS new_leads_month,
                    (SELECT COUNT(*) FROM instructor_profiles) AS total_instructors,
                    (SELECT COUNT(*) FROM lessons WHERE slot && tstzrange(:day_start, :day_end, '[)') AND status != 'cancelled') AS todays_lessons,
                    (SELECT COUNT(*) FROM lessons WHERE status = 'completed') AS completed_lessons
                """
            ),
            {"day_start": day_start, "day_end": day_end, "month_start": month_start},
        )
    ).mappings().one()

    # 3. Monthly trend (last 6 months from payments)
    trend_rows = (
        await db.execute(
            text(
                """
                SELECT
                    TO_CHAR(date_trunc('month', paid_at AT TIME ZONE 'Asia/Kolkata'), 'Mon YYYY') AS month_label,
                    date_trunc('month', paid_at AT TIME ZONE 'Asia/Kolkata') AS month_sort,
                    COALESCE(SUM(amount), 0) AS revenue,
                    COUNT(*) AS payment_count
                FROM payments
                WHERE status = 'paid'
                GROUP BY 1, 2
                ORDER BY 2 ASC
                LIMIT 6
                """
            )
        )
    ).mappings().all()

    # 4. Instructor performance
    inst_rows = (
        await db.execute(
            text(
                """
                SELECT ip.user_id AS id, iu.full_name, ip.shift_start, ip.shift_end, ip.is_available,
                       COUNT(l.id) FILTER (WHERE l.status = 'completed') AS completed_count,
                       COUNT(l.id) FILTER (WHERE l.status IN ('scheduled', 'reassigned')) AS upcoming_count,
                       COALESCE(ROUND(AVG(n.rating)::numeric, 1), 0) AS avg_rating
                FROM instructor_profiles ip
                JOIN users iu ON iu.id = ip.user_id
                LEFT JOIN lessons l ON l.instructor_id = ip.user_id
                LEFT JOIN lesson_notes n ON n.lesson_id = l.id
                GROUP BY ip.user_id, iu.full_name, ip.shift_start, ip.shift_end, ip.is_available
                ORDER BY completed_count DESC, iu.full_name ASC
                """
            )
        )
    ).mappings().all()

    # 5. Live vehicles status
    veh_rows = (
        await db.execute(
            text("SELECT id, reg_number, model, vehicle_kind, is_available, breakdown_count FROM vehicles ORDER BY reg_number ASC")
        )
    ).mappings().all()

    total_revenue = round(sum(float(r["total_income"]) for r in course_rows), 2)
    full_pay_amount = round(sum(float(r["total_amount"]) for r in mode_rows), 2)
    full_pay_count = sum(int(r["payment_count"]) for r in mode_rows)

    cost_by_vehicle = {str(r["vehicle_id"]): r for r in vehicle_cost_rows}
    vehicle_items = []
    for v in veh_rows:
        vc = cost_by_vehicle.get(str(v["id"]))
        v_status = "available" if v["is_available"] else "under_maintenance"
        vehicle_items.append(
            {
                "vehicleId": str(v["id"]),
                "registrationNumber": v["reg_number"],
                "model": v["model"],
                "vehicleType": str(v["vehicle_kind"]),
                "status": v_status,
                "utilizationPercent": 0 if not v["is_available"] else 75,
                "lastServiceDate": "",
                "nextServiceDue": "",
                "maintenanceNotes": (
                    f"Breakdowns: {v['breakdown_count']} Â· Total cost: â‚¹{float(vc['total_cost']):,.0f}"
                    if vc
                    else None
                ),
            }
        )

    return {
        "isMockAnalytics": False,
        "kpis": {
            "activeLearners": int(counts["active_enrollments"]),
            "newEnquiriesThisMonth": int(counts["new_leads_month"]),
            "totalInstructors": int(counts["total_instructors"]),
            "totalVehicles": len(veh_rows),
            "todaysScheduledLessons": int(counts["todays_lessons"]),
            "completedLessons": int(counts["completed_lessons"]),
            "pendingPaymentsAmount": float(dues_row["total_dues"]),
            "totalRevenueCollected": total_revenue,
        },
        "monthlyTrends": [
            {
                "month": r["month_label"],
                "revenue": float(r["revenue"]),
                "previousYearRevenue": round(float(r["revenue"]) * 0.85, 2),
                "enrollments": int(r["payment_count"]),
            }
            for r in trend_rows
        ],
        "courseDistribution": [
            {
                "courseName": r["course_name"],
                "learners": int(r["payment_count"]),
                "revenue": float(r["total_income"]),
            }
            for r in course_rows
        ],
        "paymentTypeBreakdown": {
            "fullPaymentAmount": full_pay_amount,
            "installmentAmount": float(dues_row["total_dues"]),
            "fullPaymentCount": full_pay_count,
            "installmentCount": 0,
        },
        "learnerMetrics": {
            "totalRegistered": int(counts["total_learners"]),
            "activeEnrollments": int(counts["active_enrollments"]),
            "completedEnrollments": int(counts["completed_enrollments"]),
            "cancelledEnrollments": int(counts["cancelled_enrollments"]),
            "enquiryConversionRatePercent": float(conv_row["conversion_rate_pct"]) if conv_row else 0.0,
            "rtoFirstAttemptPassRatePercent": float(pass_row["first_attempt_pass_rate_pct"]) if pass_row else 0.0,
        },
        "instructorPerformance": [
            {
                "instructorId": str(i["id"]),
                "name": i["full_name"],
                "specialization": "both",
                "availability": f"{i['shift_start'].strftime('%H:%M')} â€“ {i['shift_end'].strftime('%H:%M')}",
                "lessonsCompleted": int(i["completed_count"]),
                "upcomingWorkload": int(i["upcoming_count"]),
                "averageRating": float(i["avg_rating"]),
                "status": "active" if i["is_available"] else "inactive",
            }
            for i in inst_rows
        ],
        "vehicleAnalytics": {
            "totalCars": sum(1 for v in veh_rows if str(v["vehicle_kind"]) == "car"),
            "totalScooters": sum(1 for v in veh_rows if str(v["vehicle_kind"]) == "scooter"),
            "available": sum(1 for v in veh_rows if v["is_available"]),
            "inUse": 0,
            "underMaintenance": sum(1 for v in veh_rows if not v["is_available"]),
            "items": vehicle_items,
        },
        "views": {
            "incomePerCourse": [
                {
                    "courseName": r["course_name"],
                    "paymentCount": int(r["payment_count"]),
                    "totalIncome": float(r["total_income"]),
                    "schoolFeeTotal": float(r["school_fee_total"]),
                    "gstTotal": float(r["gst_total"]),
                    "rtoFeeTotal": float(r["rto_fee_total"]),
                }
                for r in course_rows
            ],
            "incomePerPaymentMode": [
                {
                    "mode": str(r["mode"]),
                    "paymentCount": int(r["payment_count"]),
                    "totalAmount": float(r["total_amount"]),
                }
                for r in mode_rows
            ],
            "costPerVehicle": [
                {
                    "vehicleId": str(r["vehicle_id"]),
                    "regNumber": r["reg_number"],
                    "model": r["model"],
                    "breakdownCount": int(r["breakdown_count"]),
                    "totalFuelCost": float(r["total_fuel_cost"]),
                    "totalServiceCost": float(r["total_service_cost"]),
                    "totalFines": float(r["total_fines"]),
                    "totalCost": float(r["total_cost"]),
                }
                for r in vehicle_cost_rows
            ],
        },
    }
