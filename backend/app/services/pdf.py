"""WeasyPrint HTML-to-PDF generators for GST invoices and signed enrollment forms."""

from __future__ import annotations

import base64
import mimetypes
import os
import uuid
from datetime import datetime
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from jinja2 import Environment, FileSystemLoader, select_autoescape
from weasyprint import HTML

IST = ZoneInfo("Asia/Kolkata")
TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "/app/uploads")).resolve()

SCHOOL_NAME = os.getenv("SCHOOL_NAME", "DriveFlow Driving School")
SCHOOL_ADDRESS = os.getenv("SCHOOL_ADDRESS", "MG Road, Bengaluru, Karnataka 560001")
SCHOOL_PHONE = os.getenv("SCHOOL_PHONE", "+91 80 4000 1234")
SCHOOL_GSTIN = os.getenv("SCHOOL_GSTIN", "29ABCDE1234F1Z5")

_jinja_env = Environment(
    loader=FileSystemLoader(str(TEMPLATES_DIR)),
    autoescape=select_autoescape(["html", "xml"]),
)


def _money(value: Decimal | int | float | str | None) -> Decimal:
    return Decimal(str(value if value is not None else 0)).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )


def _fmt_inr(value: Decimal) -> str:
    return f"{value:,.2f}"


def _format_ist(value: Any) -> str:
    if isinstance(value, datetime):
        dt = value if value.tzinfo else value.replace(tzinfo=IST)
        return dt.astimezone(IST).strftime("%d %b %Y, %I:%M %p IST")
    if value:
        return str(value)
    return datetime.now(IST).strftime("%d %b %Y, %I:%M %p IST")


def _load_signature_data_uri(signature_path: str | None) -> str | None:
    if not signature_path:
        return None
    if signature_path.startswith("data:image/"):
        return signature_path

    candidate = Path(signature_path)
    if not candidate.is_absolute():
        candidate = (UPLOAD_DIR / signature_path).resolve()
    else:
        candidate = candidate.resolve()

    try:
        candidate.relative_to(UPLOAD_DIR)
    except ValueError:
        return None

    if not candidate.is_file():
        return None

    mime, _ = mimetypes.guess_type(candidate.name)
    mime = mime or "image/png"
    b64 = base64.b64encode(candidate.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def render_invoice_pdf(invoice_data: dict[str, Any]) -> bytes:
    """Render a GST tax invoice PDF (18% GST on school_fee, tax-free RTO pass-through).

    Accepted keys in ``invoice_data`` (with sensible defaults for missing optional fields):
      - ``invoice_number`` (int | str)
      - ``issued_at`` (datetime | str)
      - ``learner_name``, ``learner_phone``, ``learner_address``
      - ``course_name``, ``payment_mode``, ``category``, ``reference_no``, ``status``
      - ``school_fee``, ``gst_amount`` (auto-computed at 18% if omitted),
        ``rto_fee``, ``total_amount`` (auto-computed if omitted)
    """
    school_fee = _money(invoice_data.get("school_fee"))
    gst_amount = (
        _money(invoice_data["gst_amount"])
        if invoice_data.get("gst_amount") is not None
        else _money(school_fee * Decimal("0.18"))
    )
    rto_fee = _money(invoice_data.get("rto_fee"))
    total_amount = (
        _money(invoice_data["total_amount"])
        if invoice_data.get("total_amount") is not None
        else _money(school_fee + gst_amount + rto_fee)
    )

    cgst = _money(gst_amount / Decimal("2"))
    sgst = _money(gst_amount - cgst)

    raw_num = invoice_data.get("invoice_number", 0)
    try:
        invoice_code = f"INV-{int(raw_num):05d}"
    except (TypeError, ValueError):
        invoice_code = str(raw_num)

    category_raw = str(invoice_data.get("category") or "course_fee")
    category_label = category_raw.replace("_", " ").title()

    template = _jinja_env.get_template("invoice.html")
    html_content = template.render(
        school_name=SCHOOL_NAME,
        school_address=SCHOOL_ADDRESS,
        school_phone=SCHOOL_PHONE,
        school_gstin=SCHOOL_GSTIN,
        invoice_code=invoice_code,
        issued_at=_format_ist(invoice_data.get("issued_at")),
        payment_status=str(invoice_data.get("status") or "PAID").upper(),
        learner_name=str(invoice_data.get("learner_name") or "Learner"),
        learner_phone=invoice_data.get("learner_phone") or "",
        learner_address=invoice_data.get("learner_address") or "",
        course_name=str(invoice_data.get("course_name") or "Driving Course"),
        payment_mode=str(invoice_data.get("payment_mode") or "UPI").upper(),
        category_label=category_label,
        reference_no=invoice_data.get("reference_no") or "",
        school_fee_fmt=_fmt_inr(school_fee),
        cgst_fmt=_fmt_inr(cgst),
        sgst_fmt=_fmt_inr(sgst),
        gst_fmt=_fmt_inr(gst_amount),
        rto_fee_fmt=_fmt_inr(rto_fee),
        total_fmt=_fmt_inr(total_amount),
    )
    return HTML(string=html_content).write_pdf()


def render_enrollment_pdf(
    learner_data: dict[str, Any],
    signature_path: str | None = None,
) -> bytes:
    """Render a signed learner enrollment form PDF with optional embedded e-signature."""
    school_fee = _money(learner_data.get("fee_amount", learner_data.get("school_fee")))
    gst_amount = (
        _money(learner_data["gst_amount"])
        if learner_data.get("gst_amount") is not None
        else _money(school_fee * Decimal("0.18"))
    )
    rto_fee = _money(learner_data.get("rto_fee_amount", learner_data.get("rto_fee")))
    total_amount = _money(school_fee + gst_amount + rto_fee)
    extra_lesson_fee = _money(learner_data.get("extra_lesson_fee", 450))

    vehicle_kind_raw = learner_data.get("vehicle_kind")
    vehicle_kind = (
        str(vehicle_kind_raw).replace("_", " ").title()
        if vehicle_kind_raw
        else "Combo (Car + Scooter)"
    )

    sig_source = signature_path or learner_data.get("signature_path")
    signature_data_uri = _load_signature_data_uri(sig_source)

    template = _jinja_env.get_template("enrollment.html")
    html_content = template.render(
        school_name=SCHOOL_NAME,
        school_address=SCHOOL_ADDRESS,
        school_phone=SCHOOL_PHONE,
        enrollment_id=learner_data.get("enrollment_id") or "",
        enrolled_at=_format_ist(learner_data.get("enrolled_at")),
        full_name=str(learner_data.get("full_name") or "Learner"),
        phone=str(learner_data.get("phone") or "—"),
        dob=str(learner_data.get("dob") or "—"),
        gender=str(learner_data.get("gender") or "—").title(),
        address=str(learner_data.get("address") or "—"),
        docs_complete=bool(learner_data.get("docs_complete", False)),
        course_name=str(learner_data.get("course_name") or "Driving Course"),
        vehicle_kind=vehicle_kind,
        total_lessons=int(learner_data.get("total_lessons") or 0),
        extra_lesson_fee_fmt=_fmt_inr(extra_lesson_fee),
        school_fee_fmt=_fmt_inr(school_fee),
        gst_fmt=_fmt_inr(gst_amount),
        rto_fee_fmt=_fmt_inr(rto_fee),
        total_fmt=_fmt_inr(total_amount),
        signature_data_uri=signature_data_uri,
    )
    return HTML(string=html_content).write_pdf()


def render_dashboard_pdf(summary_data: dict[str, Any]) -> bytes:
    """Render an executive owner dashboard summary PDF from the 6 Postgres views."""
    income_per_course_raw = summary_data.get("income_per_course") or []
    income_per_mode_raw = summary_data.get("income_per_payment_mode") or []
    outstanding_dues_raw = summary_data.get("outstanding_dues") or []
    cost_per_vehicle_raw = summary_data.get("cost_per_vehicle") or []
    conversion = summary_data.get("conversion_rate") or {}
    pass_rate = summary_data.get("first_attempt_pass_rate") or {}

    total_income = sum((_money(r.get("total_income")) for r in income_per_course_raw), Decimal("0.00"))
    total_dues = sum((_money(r.get("outstanding_due")) for r in outstanding_dues_raw), Decimal("0.00"))

    income_per_course = [
        {
            "course_name": r.get("course_name", "—"),
            "payment_count": int(r.get("payment_count") or 0),
            "total_income_fmt": _fmt_inr(_money(r.get("total_income"))),
        }
        for r in income_per_course_raw
    ]
    income_per_mode = [
        {
            "mode_label": str(r.get("mode") or "—").upper(),
            "payment_count": int(r.get("payment_count") or 0),
            "total_amount_fmt": _fmt_inr(_money(r.get("total_amount"))),
        }
        for r in income_per_mode_raw
    ]
    outstanding_dues = [
        {
            "full_name": r.get("full_name", "—"),
            "course_name": r.get("course_name", "—"),
            "expected_total_fmt": _fmt_inr(_money(r.get("expected_total"))),
            "total_paid_fmt": _fmt_inr(_money(r.get("total_paid"))),
            "outstanding_due_fmt": _fmt_inr(_money(r.get("outstanding_due"))),
        }
        for r in outstanding_dues_raw[:10]
    ]
    cost_per_vehicle = [
        {
            "reg_number": r.get("reg_number", "—"),
            "model": r.get("model", "—"),
            "fuel_fmt": _fmt_inr(_money(r.get("total_fuel_cost"))),
            "service_fmt": _fmt_inr(_money(r.get("total_service_cost"))),
            "fines_fmt": _fmt_inr(_money(r.get("total_fines"))),
            "breakdown_count": int(r.get("breakdown_count") or 0),
            "total_cost_fmt": _fmt_inr(_money(r.get("total_cost"))),
        }
        for r in cost_per_vehicle_raw[:10]
    ]

    template = _jinja_env.get_template("dashboard.html")
    html_content = template.render(
        school_name=SCHOOL_NAME,
        period_label=str(summary_data.get("period_label") or "All Time"),
        generated_at=_format_ist(summary_data.get("generated_at")),
        total_income_fmt=_fmt_inr(total_income),
        total_dues_fmt=_fmt_inr(total_dues),
        overdue_count=len(outstanding_dues_raw),
        conversion_rate_pct=str(conversion.get("conversion_rate_pct") or "0.00"),
        converted_leads=int(conversion.get("converted_leads") or 0),
        total_leads=int(conversion.get("total_leads") or 0),
        pass_rate_pct=str(pass_rate.get("first_attempt_pass_rate_pct") or "0.00"),
        passed_first_attempt=int(pass_rate.get("passed_first_attempt") or 0),
        total_tested=int(pass_rate.get("total_tested") or 0),
        income_per_course=income_per_course,
        income_per_mode=income_per_mode,
        outstanding_dues=outstanding_dues,
        cost_per_vehicle=cost_per_vehicle,
    )
    return HTML(string=html_content).write_pdf()


def save_pdf_bytes(pdf_bytes: bytes, category: str, filename_prefix: str) -> str:
    """Persist generated PDF bytes inside UPLOAD_DIR and return the relative path."""
    folder = UPLOAD_DIR / category
    folder.mkdir(parents=True, exist_ok=True)
    filename = f"{filename_prefix}_{uuid.uuid4().hex[:8]}.pdf"
    (folder / filename).write_bytes(pdf_bytes)
    return f"{category}/{filename}"
