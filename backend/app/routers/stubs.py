from fastapi import APIRouter, Query

router = APIRouter(tags=["Stubs (Tier 1 Contract)"])


@router.get("/health")
async def health():
    return {"status": "ok"}


@router.post("/auth/login")
async def login():
    return {
        "access_token": "stub-jwt-token",
        "token_type": "bearer",
        "user": {"id": 1, "name": "Demo Office", "role": "office"},
    }


@router.get("/auth/me")
async def auth_me():
    return {"id": 1, "name": "Demo Office", "role": "office", "email": "office@school.test"}


@router.get("/leads")
async def list_leads(limit: int = 20, offset: int = 0):
    return {
        "items": [
            {
                "id": 1,
                "name": "Aarav Nair",
                "phone": "9876543210",
                "source": "whatsapp",
                "vehicle_type": "car",
                "has_ll": False,
                "pickup_address": "Kalamassery, Kochi",
                "stage": "new",
            }
        ],
        "total": 1,
        "limit": limit,
        "offset": offset,
    }


@router.get("/learners")
async def search_learners(q: str | None = Query(default=None)):
    return {
        "items": [
            {
                "id": 101,
                "name": "Meera Menon",
                "phone": "9876501234",
                "course": "LMV Standard (20 lessons)",
                "lessons_left": 14,
                "licence_stage": "ll_issued",
            }
        ],
        "total": 1,
    }


@router.get("/slots")
async def get_slots(
    date: str = Query(..., examples=["2026-12-20"]),
    vehicle_type: str = Query("car", pattern="^(car|scooter)$"),
    woman_instructor: bool = False,
    home_pickup: bool = False,
):
    return {
        "date": date,
        "vehicle_type": vehicle_type,
        "slots": [
            {"start": f"{date}T06:00:00+05:30", "end": f"{date}T06:45:00+05:30", "available": True},
            {"start": f"{date}T07:00:00+05:30", "end": f"{date}T07:45:00+05:30", "available": True},
        ],
    }


@router.post("/lessons")
async def book_lesson():
    return {
        "id": 501,
        "learner_id": 101,
        "instructor_id": 3,
        "vehicle_id": 7,
        "start": "2026-12-20T07:00:00+05:30",
        "end": "2026-12-20T07:45:00+05:30",
        "status": "booked",
        "extra_charge": "0.00",
    }


@router.get("/dashboard")
async def dashboard(range: str = Query("today", pattern="^(today|week|month)$")):
    return {
        "range": range,
        "income_by_course": [{"course": "LMV Standard", "amount": "45000.00"}],
        "income_by_mode": [{"mode": "upi", "amount": "30000.00"}, {"mode": "cash", "amount": "15000.00"}],
        "outstanding_dues": "18500.00",
        "conversion_rate": 0.42,
        "first_attempt_pass_rate": 0.78,
    }