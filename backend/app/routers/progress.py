import hmac
import re
from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.errors import AppError
from app.core.security import create_share_token, decode_share_token, get_current_user
from app.routers.auth import generate_progress_code
from app.services.audit import log_audit

router = APIRouter(tags=["Parent Progress (Loginless)"])
IST = ZoneInfo("Asia/Kolkata")


class TrackProgressRequest(BaseModel):
    progress_code: str = Field(..., min_length=4, description="e.g. FG-XXXX-XXXX")
    phone_last4: str = Field(..., min_length=4, max_length=4, description="Last 4 digits of guardian phone")


class CreateShareLinkRequest(BaseModel):
    expires_days: int = Field(default=7, ge=1, le=90)


class RevokeShareLinkRequest(BaseModel):
    regenerate_code: bool = Field(default=False)


async def _build_progress_snapshot(db: AsyncSession, learner_id: str) -> dict:
    learner_row = (
        await db.execute(
            text(
                """
                SELECT lp.user_id, u.full_name, lp.guardian_name, lp.progress_code,
                       lp.docs_complete, lp.share_version
                FROM learner_profiles lp
                JOIN users u ON u.id = lp.user_id
                WHERE lp.user_id = :lid
                LIMIT 1
                """
            ),
            {"lid": learner_id},
        )
    ).mappings().first()
    if not learner_row:
        raise AppError("TRACKING_NOT_FOUND", "No learner found for this tracking link", status_code=404)

    enr = (
        await db.execute(
            text(
                """
                SELECT e.id, e.total_lessons, e.lessons_remaining, e.status,
                       c.name AS course_name, c.vehicle_kind, c.fee_amount, c.rto_fee_amount
                FROM enrollments e
                JOIN courses c ON c.id = e.course_id
                WHERE e.learner_id = :lid
                ORDER BY (e.status = 'active') DESC, e.enrolled_at DESC
                LIMIT 1
                """
            ),
            {"lid": learner_id},
        )
    ).mappings().first()

    lic = (
        await db.execute(
            text(
                """
                SELECT lt.stage, lt.ll_number, lt.ll_issued_date, lt.earliest_test_date,
                       lt.ll_expiry_date, lt.test_date, lt.attempt_count,
                       v.reg_number AS test_vehicle_reg
                FROM licence_tracking lt
                LEFT JOIN vehicles v ON v.id = lt.test_vehicle_id
                WHERE lt.learner_id = :lid
                LIMIT 1
                """
            ),
            {"lid": learner_id},
        )
    ).mappings().first()

    lesson_rows = (
        await db.execute(
            text(
                """
                SELECT l.id, l.vehicle_kind, lower(l.slot) AS start_time, upper(l.slot) AS end_time,
                       l.status, l.home_pickup, iu.full_name AS instructor_name,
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
            {"lid": learner_id},
        )
    ).mappings().all()

    paid_sum = (
        await db.execute(
            text(
                """
                SELECT COALESCE(SUM(amount), 0)
                FROM payments
                WHERE learner_id = :lid AND status = 'paid'
                """
            ),
            {"lid": learner_id},
        )
    ).scalar_one()

    test_row = (
        await db.execute(
            text(
                """
                SELECT score, total_questions, passed_readiness, attempted_at
                FROM test_attempts
                WHERE learner_id = :lid
                ORDER BY attempted_at DESC
                LIMIT 1
                """
            ),
            {"lid": learner_id},
        )
    ).mappings().first()

    skill_scores: dict[str, int] = {}
    latest_note = None
    upcoming_lessons = []
    for r in lesson_rows:
        if r["rating"] and isinstance(r["skills_practised"], list):
            for sk in r["skills_practised"]:
                if isinstance(sk, str):
                    skill_scores[sk] = int(r["rating"])
        if r["note_text"]:
            latest_note = {
                "note": r["note_text"],
                "rating": int(r["rating"]) if r["rating"] is not None else None,
                "instructor_name": r["instructor_name"],
                "date": r["start_time"].astimezone(IST).strftime("%Y-%m-%d"),
            }
        if str(r["status"]) in ("scheduled", "reassigned"):
            st = r["start_time"].astimezone(IST)
            en = r["end_time"].astimezone(IST)
            upcoming_lessons.append(
                {
                    "date": st.strftime("%Y-%m-%d"),
                    "start_time": st.strftime("%H:%M"),
                    "end_time": en.strftime("%H:%M"),
                    "instructor_name": r["instructor_name"],
                    "vehicle_reg": r["vehicle_reg"],
                    "home_pickup": bool(r["home_pickup"]),
                    "status": str(r["status"]),
                }
            )

    total_lessons = int(enr["total_lessons"]) if enr else 0
    remaining_lessons = int(enr["lessons_remaining"]) if enr else 0
    completed_lessons = max(0, total_lessons - remaining_lessons)

    school_fee = float(enr["fee_amount"]) if enr else 0.0
    gst_est = round(school_fee * 0.18, 2)
    rto_fee = float(enr["rto_fee_amount"]) if enr else 0.0
    total_fee = round(school_fee + gst_est + rto_fee, 2)
    paid_amount = float(paid_sum or 0)
    pending_amount = max(0.0, round(total_fee - paid_amount, 2))

    today_ist = datetime.now(IST).date()
    days_until_eligible = None
    if lic and lic["earliest_test_date"]:
        days_until_eligible = max(0, (lic["earliest_test_date"] - today_ist).days)

    return {
        "learner": {
            "full_name": learner_row["full_name"],
            "guardian_name": learner_row["guardian_name"],
            "docs_complete": bool(learner_row["docs_complete"]),
            "progress_code": learner_row["progress_code"],
        },
        "course": {
            "name": enr["course_name"] if enr else "Unenrolled",
            "vehicle_kind": str(enr["vehicle_kind"]) if enr and enr["vehicle_kind"] else "car",
            "total_lessons": total_lessons,
            "completed_lessons": completed_lessons,
            "lessons_remaining": remaining_lessons,
            "status": str(enr["status"]) if enr else "none",
        },
        "skills": skill_scores,
        "latest_note": latest_note,
        "upcoming_lessons": upcoming_lessons[:5],
        "licence": (
            {
                "stage": str(lic["stage"]),
                "ll_number": lic["ll_number"],
                "ll_issued_date": lic["ll_issued_date"].isoformat() if lic["ll_issued_date"] else None,
                "earliest_test_date": lic["earliest_test_date"].isoformat() if lic["earliest_test_date"] else None,
                "ll_expiry_date": lic["ll_expiry_date"].isoformat() if lic["ll_expiry_date"] else None,
                "test_date": lic["test_date"].isoformat() if lic["test_date"] else None,
                "test_vehicle_reg": lic["test_vehicle_reg"],
                "attempt_count": int(lic["attempt_count"] or 0),
                "days_until_eligible": days_until_eligible,
            }
            if lic
            else None
        ),
        "theory_test": (
            {
                "score": int(test_row["score"]),
                "total_questions": int(test_row["total_questions"]),
                "passed_readiness": bool(test_row["passed_readiness"]),
                "attempted_at": test_row["attempted_at"].isoformat(),
            }
            if test_row
            else None
        ),
        "fees": {
            "school_fee": school_fee,
            "gst_amount": gst_est,
            "rto_fee": rto_fee,
            "total_fee": total_fee,
            "paid_amount": paid_amount,
            "pending_amount": pending_amount,
        },
    }


def _can_manage_learner_share(current_user: dict, learner_id: str) -> bool:
    roles = current_user.get("roles") or []
    if current_user.get("is_admin") or "owner" in roles or "office" in roles:
        return True
    return str(current_user.get("id")) == str(learner_id)


@router.post("/public/track")
async def track_progress(body: TrackProgressRequest, db: AsyncSession = Depends(get_db)):
    code = body.progress_code.strip().upper()
    last4 = re.sub(r"\D", "", body.phone_last4 or "")
    if len(last4) != 4:
        raise AppError("VALIDATION_ERROR", "Enter the last 4 digits of the guardian mobile number", status_code=422, field="phone_last4")

    row = (
        await db.execute(
            text("SELECT user_id, guardian_phone FROM learner_profiles WHERE UPPER(progress_code) = :code LIMIT 1"),
            {"code": code},
        )
    ).mappings().first()
    if not row or not row["guardian_phone"]:
        raise AppError("TRACKING_NOT_FOUND", "No matching student record found. Check the progress code and last 4 digits.", status_code=404)

    gp_digits = re.sub(r"\D", "", row["guardian_phone"])
    if len(gp_digits) < 4 or not hmac.compare_digest(gp_digits[-4:], last4):
        raise AppError("TRACKING_NOT_FOUND", "No matching student record found. Check the progress code and last 4 digits.", status_code=404)

    return await _build_progress_snapshot(db, str(row["user_id"]))


@router.post("/learners/{learner_id}/share-link")
async def create_learner_share_link(
    learner_id: UUID,
    body: CreateShareLinkRequest | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    lid = str(learner_id)
    if not _can_manage_learner_share(current_user, lid):
        raise AppError("FORBIDDEN", "You can only create a share link for your own progress", status_code=403)

    row = (
        await db.execute(
            text("SELECT user_id, progress_code, share_version FROM learner_profiles WHERE user_id = :lid LIMIT 1"),
            {"lid": lid},
        )
    ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Learner not found", status_code=404)

    expires_days = body.expires_days if body else 7
    token, expires_at = create_share_token(lid, int(row["share_version"]), expires_days=expires_days)
    return {
        "token": token,
        "url": f"/progress/shared/{token}",
        "expires_at": expires_at.isoformat(),
        "progress_code": row["progress_code"],
        "share_version": int(row["share_version"]),
    }


@router.post("/learners/{learner_id}/share-link/revoke")
async def revoke_learner_share_links(
    learner_id: UUID,
    body: RevokeShareLinkRequest | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    lid = str(learner_id)
    if not _can_manage_learner_share(current_user, lid):
        raise AppError("FORBIDDEN", "You can only revoke share links for your own progress", status_code=403)

    regen = bool(body and body.regenerate_code)
    new_code = generate_progress_code() if regen else None
    if regen:
        row = (
            await db.execute(
                text(
                    """
                    UPDATE learner_profiles
                    SET share_version = share_version + 1,
                        progress_code = :code
                    WHERE user_id = :lid
                    RETURNING user_id, progress_code, share_version
                    """
                ),
                {"lid": lid, "code": new_code},
            )
        ).mappings().first()
    else:
        row = (
            await db.execute(
                text(
                    """
                    UPDATE learner_profiles
                    SET share_version = share_version + 1
                    WHERE user_id = :lid
                    RETURNING user_id, progress_code, share_version
                    """
                ),
                {"lid": lid},
            )
        ).mappings().first()
    if not row:
        raise AppError("NOT_FOUND", "Learner not found", status_code=404)

    await log_audit(
        db=db,
        actor_user_id=current_user["id"],
        action="revoke_share_links",
        entity_type="learner",
        entity_id=lid,
        payload={"new_share_version": int(row["share_version"]), "regenerated_code": regen},
        commit=False,
    )
    await db.commit()
    return {
        "learner_id": lid,
        "share_version": int(row["share_version"]),
        "progress_code": row["progress_code"],
        "message": "All previously issued share links have been revoked.",
    }


@router.get("/public/progress/shared/{token}")
async def get_shared_progress(token: str, db: AsyncSession = Depends(get_db)):
    decoded = decode_share_token(token)
    lid = decoded["learner_id"]
    token_sv = decoded["share_version"]

    row = (
        await db.execute(
            text("SELECT share_version FROM learner_profiles WHERE user_id = :lid LIMIT 1"),
            {"lid": lid},
        )
    ).mappings().first()
    if not row:
        raise AppError("TRACKING_NOT_FOUND", "Learner profile not found", status_code=404)
    if int(row["share_version"]) != token_sv:
        raise AppError("SHARE_LINK_REVOKED", "This share link has been revoked. Request a new link from the learner or office.", status_code=401)

    return await _build_progress_snapshot(db, lid)
