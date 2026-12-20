"""Seed script for the Driving School Management System (PostgreSQL 16).

Reads SYNC_DATABASE_URL from the repository root .env file and populates all
20 tables with deterministic, constraint-safe demo data inside a single
transaction.

Requirements:
    pip install psycopg2-binary bcrypt
"""

from __future__ import annotations

import json
import os
import random
import secrets
import sys
import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

try:
    import bcrypt
except ImportError as exc:
    raise SystemExit(
        "Missing dependency 'bcrypt'. Install it with: pip install bcrypt"
    ) from exc

try:
    import psycopg2
    from psycopg2.extras import Json
except ImportError:
    try:
        import psycopg as psycopg2  # type: ignore[no-redef]
        from psycopg.types.json import Json  # type: ignore[no-redef]
    except ImportError as exc:
        raise SystemExit(
            "Missing PostgreSQL driver. Install psycopg2-binary (or psycopg)."
        ) from exc

IST = timezone(timedelta(hours=5, minutes=30))
REPO_ROOT = Path(__file__).resolve().parent.parent
SEED = 42


def load_env_file(env_path: Path) -> None:
    """Populate os.environ from .env without requiring python-dotenv."""
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def q2(value: Decimal | int | float | str) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def build_slot(day: date, start_t: time, minutes: int) -> tuple[datetime, datetime, str]:
    start_dt = datetime.combine(day, start_t, tzinfo=IST)
    end_dt = start_dt + timedelta(minutes=minutes)
    # Canonical half-open tstzrange literal '[start,end)'
    return start_dt, end_dt, f"[{start_dt.isoformat()},{end_dt.isoformat()})"


def has_overlap(busy: list[tuple[datetime, datetime]], start_dt: datetime, end_dt: datetime) -> bool:
    for s, e in busy:
        if start_dt < e and end_dt > s:
            return True
    return False


INDIAN_FIRST_MALE = [
    "Aarav", "Rohan", "Vikram", "Arjun", "Karthik", "Siddharth", "Rahul", "Pranav",
    "Nikhil", "Aditya", "Suresh", "Rajesh", "Manoj", "Deepak", "Harsh", "Varun",
    "Kiran", "Gaurav", "Ashish", "Mahesh", "Sanjay", "Ajay", "Akash", "Ritesh",
]
INDIAN_FIRST_FEMALE = [
    "Ananya", "Priya", "Sneha", "Kavya", "Divya", "Meera", "Pooja", "Neha",
    "Aishwarya", "Shreya", "Nandini", "Lakshmi", "Swati", "Deepika", "Ritu", "Tanvi",
    "Ishita", "Bhavna", "Radha", "Sonal",
]
INDIAN_LAST = [
    "Sharma", "Verma", "Nair", "Reddy", "Patel", "Iyer", "Rao", "Kulkarni",
    "Menon", "Desai", "Joshi", "Gupta", "Mehta", "Bhat", "Shetty", "Pillai",
    "Kumar", "Singh", "Chopra", "Hegde", "Kapoor", "Gowda", "Banerjee", "Mishra",
]
AREAS = [
    "Indiranagar", "Koramangala", "Jayanagar", "Whitefield", "HSR Layout",
    "Malleshwaram", "Rajajinagar", "BTM Layout", "JP Nagar", "Marathahalli",
    "Hebbal", "Yelahanka", "Basavanagudi", "Electronic City", "Banashankari",
]
SKILLS_CAR = [
    "Clutch control", "Gear shifting", "Lane discipline", "Mirror checks",
    "Parallel parking", "Reverse parking", "Hill start", "Roundabout entry",
    "Emergency braking", "Highway merging", "Night visibility", "Traffic signals",
]
SKILLS_SCOOTER = [
    "Balance & throttle", "Slow-speed turns", "Figure-8 control", "Braking balance",
    "Mirror checks", "Indicator timing", "Lane positioning", "U-turn control",
    "Pillion awareness", "Wet-road braking",
]
LESSON_NOTE_TEMPLATES = [
    "Good control during city traffic. Needs smoother transitions at junctions.",
    "Confident handling and timely mirror checks. Practise parking again next session.",
    "Improved steadily on steering precision and speed moderation.",
    "Completed drill smoothly. Focus on anticipation at zebra crossings.",
    "Slightly hesitant on inclines; repeated hill-start exercise twice with success.",
    "Excellent lane discipline and calm reaction to heavy traffic.",
]
LEAD_SOURCES = ["walk_in", "google", "instagram", "referral", "whatsapp", "website"]
PAYMENT_MODES = ["upi", "card", "cash"]

# 40 realistic Indian road-sign & traffic-rule test questions
TEST_QUESTIONS = [
    ("What does a triangular red-bordered road sign indicate?", ["Mandatory instruction", "Cautionary warning", "Informatory guidance", "No-parking zone"], 1, "road_signs"),
    ("What does a circular road sign with a red border generally signify?", ["Information about facilities", "Mandatory/prohibitory order", "Roadwork ahead", "School zone"], 1, "road_signs"),
    ("What shape is a standard STOP sign in India?", ["Circle", "Triangle", "Octagon", "Square"], 2, "road_signs"),
    ("What shape is a GIVE WAY sign?", ["Inverted triangle", "Circle", "Diamond", "Rectangle"], 0, "road_signs"),
    ("What does a blue rectangular road sign indicate?", ["Warning", "Prohibition", "Information / facilities", "Speed limit"], 2, "road_signs"),
    ("A blue circular sign with a white straight arrow means:", ["One-way street ahead", "Compulsory keep ahead", "No straight entry", "U-turn allowed"], 1, "road_signs"),
    ("What does a red circle with a white horizontal bar mean?", ["No parking", "No entry", "End of speed limit", "One-way exit"], 1, "road_signs"),
    ("A red circle with a blue background and a single red diagonal slash indicates:", ["No stopping or standing", "No parking", "No overtaking", "No horn"], 1, "road_signs"),
    ("A red circle with a blue background and a red cross (X) indicates:", ["No parking", "No entry", "No stopping or standing", "Hospital zone"], 2, "road_signs"),
    ("What does a flashing amber traffic light mean?", ["Stop completely and wait for green", "Slow down and proceed with caution", "Speed up to clear the junction", "Road is closed"], 1, "traffic_rules"),
    ("What does a solid yellow/amber light after green mean?", ["Accelerate before red", "Stop if safe to do so before the stop line", "Turn left only", "Overtake quickly"], 1, "traffic_rules"),
    ("Which side must you normally overtake another vehicle on Indian roads?", ["Left side", "Right side", "Either side if clear", "On the shoulder"], 1, "traffic_rules"),
    ("On a two-lane road with a solid unbroken white centre line, you should:", ["Overtake cautiously", "Not cross the line to overtake", "Park next to it", "Use the line as a lane guide for two-wheelers"], 1, "traffic_rules"),
    ("What does a broken white centre line on a road mean?", ["No overtaking permitted", "You may overtake if the way is clear and safe", "Emergency lane only", "Pedestrian crossing"], 1, "traffic_rules"),
    ("At an uncontrolled intersection, who has the right of way?", ["Faster vehicle", "Larger vehicle", "Vehicle approaching from your right", "Vehicle blowing horn first"], 2, "right_of_way"),
    ("Who has the right of way at a zebra crossing?", ["Turning cars", "Pedestrians crossing the road", "Two-wheelers", "Public buses"], 1, "right_of_way"),
    ("When an ambulance with flashing siren approaches from behind, you must:", ["Race ahead of it", "Stop immediately in the middle of the lane", "Safely move to the left and give way", "Ignore it if you have a green light"], 2, "right_of_way"),
    ("At a roundabout in India, traffic already inside the roundabout:", ["Must wait for entering traffic", "Has right of way", "Must stop at every exit", "Must honk continuously"], 1, "right_of_way"),
    ("When going uphill on a narrow mountain road, who has the right of way?", ["Vehicle going downhill", "Vehicle going uphill", "Smaller vehicle", "Vehicle closest to the cliff"], 1, "right_of_way"),
    ("What is the minimum age to obtain a permanent licence for a geared motor vehicle in India?", ["16 years", "18 years", "20 years", "21 years"], 1, "traffic_rules"),
    ("What is the minimum age to drive a gearless scooter up to 50cc in India with guardian consent?", ["14 years", "15 years", "16 years", "18 years"], 2, "traffic_rules"),
    ("How long is an Indian Learner's Licence (LL) valid?", ["3 months", "6 months", "1 year", "5 years"], 1, "traffic_rules"),
    ("How many days must you wait after LL issue before taking the permanent driving test?", ["7 days", "15 days", "30 days", "60 days"], 2, "traffic_rules"),
    ("Which letter must be displayed on the front and rear of a vehicle driven by a Learner?", ["T in red", "L in red on white background", "L in black on yellow", "P in green"], 1, "traffic_rules"),
    ("What is the maximum legal blood alcohol content (BAC) limit for drivers in India?", ["0.03% (30 mg/100 ml)", "0.08% (80 mg/100 ml)", "0.05% (50 mg/100 ml)", "0.10% (100 mg/100 ml)"], 0, "penalties"),
    ("Is using a handheld mobile phone allowed while driving in India?", ["Yes, on straight roads", "Yes, at red lights", "No, except for hands-free navigation/calls as permitted", "Yes, under 30 km/h"], 2, "penalties"),
    ("What does a 'No Horn' (Silence Zone) sign apply to?", ["Only at night", "Near hospitals, schools, and courts", "Only on highways", "Only for heavy trucks"], 1, "road_signs"),
    ("What is the standard maximum speed limit near a school or hospital zone?", ["25 km/h", "50 km/h", "60 km/h", "80 km/h"], 0, "safety"),
    ("When parking on a downhill slope, your front wheels should be turned:", ["Away from the kerb", "Towards the kerb", "Straight ahead", "It does not matter"], 1, "safety"),
    ("What is the purpose of the handbrake (parking brake) when parked?", ["Improve fuel economy", "Prevent the vehicle from rolling", "Cool the engine", "Charge the battery"], 1, "safety"),
    ("What should you do when approaching an unguarded railway level crossing?", ["Cross quickly without stopping", "Stop, look both ways, and listen before crossing", "Honk and speed up", "Follow the car ahead closely"], 1, "safety"),
    ("When driving in heavy fog, which lights should you use?", ["High beam headlights", "Low beam headlights and fog lights", "Parking lights only", "No lights"], 1, "safety"),
    ("What does the 'Two-Second Rule' help you maintain?", ["Fuel efficiency", "Safe following distance in dry conditions", "Lane width", "Tyre pressure"], 1, "safety"),
    ("Which document must you carry (physically or in DigiLocker/mParivahan) while driving?", ["Passport only", "Driving Licence, RC, Insurance, and PUC", "Voter ID only", "College ID"], 1, "traffic_rules"),
    ("Before turning right or changing lanes, what is the correct sequence?", ["Steer then mirror then signal", "Signal then steer", "Mirror, Signal, Manoeuvre (MSM)", "Honk and turn"], 2, "safety"),
    ("Wearing a BIS-certified helmet is mandatory for:", ["Only the rider", "Rider and pillion (over 4 years old)", "Only on highways", "Only at night"], 1, "safety"),
    ("What does a green traffic arrow pointing left indicate?", ["All traffic may go straight", "Traffic turning left may proceed cautiously", "Stop before turning left", "U-turn allowed"], 1, "traffic_rules"),
    ("What does a triangular sign showing a falling rock signify?", ["Quarry parking", "Falling rocks ahead — drive carefully", "No overtaking", "Speed breaker"], 1, "road_signs"),
    ("You are NOT allowed to overtake when:", ["On a straight divided highway", "Approaching a blind curve, bridge, or pedestrian crossing", "The road ahead is completely clear", "A broken white line is present"], 1, "traffic_rules"),
    ("What should you do if your vehicle stalls on a railway track?", ["Stay inside and call a mechanic", "Turn off hazards", "Evacuate everyone immediately and move clear of the track", "Try pushing it alone"], 2, "safety"),
]


PROGRESS_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def generate_progress_code(existing: set[str]) -> str:
    while True:
        part1 = "".join(secrets.choice(PROGRESS_CODE_ALPHABET) for _ in range(4))
        part2 = "".join(secrets.choice(PROGRESS_CODE_ALPHABET) for _ in range(4))
        code = f"FG-{part1}-{part2}"
        if code not in existing:
            existing.add(code)
            return code


def main() -> None:
    load_env_file(REPO_ROOT / ".env")
    db_url = os.environ.get("SYNC_DATABASE_URL")
    if not db_url:
        raise SystemExit("SYNC_DATABASE_URL not found in environment or .env")

    rng = random.Random(SEED)
    today = date.today()
    now_ist = datetime.now(IST)
    demo_hash = hash_password("demo123")

    conn = psycopg2.connect(db_url)
    conn.autocommit = False

    try:
        with conn.cursor() as cur:
            # ----------------------------------------------------------------
            # 0. Roles (4 roles ONLY — owner has is_admin = TRUE, NO parent role)
            # ----------------------------------------------------------------
            role_ids: dict[str, int] = {}
            for rname, is_admin, rdesc in [
                ("owner", True, "School owner / administrator with full access"),
                ("office", False, "Front-desk office staff managing CRM, scheduling & billing"),
                ("instructor", False, "Driving instructor conducting lessons and recording progress"),
                ("learner", False, "Enrolled learner taking driving lessons and mock tests"),
            ]:
                cur.execute(
                    "INSERT INTO roles (name, is_admin, description) VALUES (%s, %s, %s) RETURNING id",
                    (rname, is_admin, rdesc),
                )
                role_ids[rname] = cur.fetchone()[0]

            # ----------------------------------------------------------------
            # 1. Users & Role Assignment helpers (4 demo logins — NO parent login)
            # ----------------------------------------------------------------
            def assign_role(user_id: str, role_name: str, assigned_by: str | None = None) -> None:
                cur.execute(
                    """
                    INSERT INTO user_roles (user_id, role_id, assigned_by)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (user_id, role_id) DO NOTHING
                    """,
                    (user_id, role_ids[role_name], assigned_by),
                )

            def insert_user(
                email: str | None,
                phone: str,
                full_name: str,
                role: str,
                password_hash: str | None = demo_hash,
                assigned_by: str | None = None,
            ) -> str:
                uid = str(uuid.uuid4())
                cur.execute(
                    """
                    INSERT INTO users (id, full_name, phone, email, password_hash, is_active)
                    VALUES (%s, %s, %s, %s, %s, TRUE)
                    """,
                    (uid, full_name, phone, email, password_hash),
                )
                assign_role(uid, role, assigned_by)
                return uid

            owner_uid = insert_user("owner@school.local", "9800000001", "Rajendra Kulkarni", "owner")
            office_uid = insert_user("office@school.local", "9800000002", "Sunita Nair", "office", assigned_by=owner_uid)
            instructor1_uid = insert_user("instructor1@school.local", "9800000003", "Vikram Sharma", "instructor", assigned_by=owner_uid)
            learner1_uid = insert_user("learner1@school.local", "9800000004", "Aarav Patel", "learner", assigned_by=office_uid)

            # ----------------------------------------------------------------
            # 2. Courses (4 courses)
            # ----------------------------------------------------------------
            courses_spec = [
                ("Car Learner", "car", 20, Decimal("7500.00"), Decimal("0.00"), Decimal("450.00")),
                ("Two-Wheeler", "scooter", 10, Decimal("3500.00"), Decimal("0.00"), Decimal("450.00")),
                ("Car + Licence", "car", 20, Decimal("10500.00"), Decimal("1500.00"), Decimal("450.00")),
                ("Refresher", "car", 1, Decimal("700.00"), Decimal("0.00"), Decimal("700.00")),
            ]
            courses = []
            for name, vkind, total_l, fee, rto, extra in courses_spec:
                cid = str(uuid.uuid4())
                cur.execute(
                    """
                    INSERT INTO courses (id, name, vehicle_kind, total_lessons, fee_amount, rto_fee_amount, extra_lesson_fee, is_active)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, TRUE)
                    """,
                    (cid, name, vkind, total_l, fee, rto, extra),
                )
                courses.append({
                    "id": cid, "name": name, "vehicle_kind": vkind,
                    "total_lessons": total_l, "fee_amount": fee,
                    "rto_fee_amount": rto, "extra_lesson_fee": extra,
                })

            # ----------------------------------------------------------------
            # 3. Instructors (10: 6 male, 4 female; 5 morning, 5 evening)
            # ----------------------------------------------------------------
            instructors_spec = [
                (instructor1_uid, "Vikram Sharma", "9800000003", "male", time(6, 0), time(13, 0), Decimal("320.00")),
                (None, "Ananya Iyer", "9800010002", "female", time(6, 0), time(13, 0), Decimal("340.00")),
                (None, "Suresh Reddy", "9800010003", "male", time(6, 0), time(13, 0), Decimal("300.00")),
                (None, "Meera Desai", "9800010004", "female", time(6, 0), time(13, 0), Decimal("330.00")),
                (None, "Manoj Gowda", "9800010005", "male", time(6, 0), time(13, 0), Decimal("310.00")),
                (None, "Priya Menon", "9800010006", "female", time(13, 0), time(20, 0), Decimal("340.00")),
                (None, "Deepak Verma", "9800010007", "male", time(13, 0), time(20, 0), Decimal("310.00")),
                (None, "Kavya Shetty", "9800010008", "female", time(13, 0), time(20, 0), Decimal("330.00")),
                (None, "Rajesh Bhat", "9800010009", "male", time(13, 0), time(20, 0), Decimal("320.00")),
                (None, "Karthik Rao", "9800010010", "male", time(13, 0), time(20, 0), Decimal("300.00")),
            ]
            instructors = []
            for idx, (linked_uid, full_name, phone, gender, s_start, s_end, rate) in enumerate(instructors_spec):
                if linked_uid is None:
                    email = f"instructor{idx + 1}@school.local"
                    linked_uid = insert_user(email, phone, full_name, "instructor", assigned_by=owner_uid)
                cur.execute(
                    """
                    INSERT INTO instructor_profiles (user_id, gender, shift_start, shift_end, hourly_rate, is_available)
                    VALUES (%s, %s, %s, %s, %s, TRUE)
                    """,
                    (linked_uid, gender, s_start, s_end, rate),
                )
                instructors.append({
                    "id": linked_uid, "user_id": linked_uid, "full_name": full_name,
                    "gender": gender, "shift_start": s_start, "shift_end": s_end,
                })

            # ----------------------------------------------------------------
            # 4. Vehicles (12 cars + 6 scooters = 18)
            # ----------------------------------------------------------------
            car_models = [
                "Maruti Swift", "Maruti Baleno", "Hyundai i20", "Hyundai Grand i10",
                "Tata Altroz", "Tata Tiago", "Honda Amaze", "Maruti Dzire",
                "Toyota Glanza", "Maruti WagonR", "Hyundai Exter", "Maruti Celerio",
            ]
            scooter_models = [
                "Honda Activa 6G", "TVS Jupiter 125", "Suzuki Access 125",
                "Honda Dio", "TVS Ntorq 125", "Yamaha Fascino",
            ]
            vehicles = []
            for i, model in enumerate(car_models):
                vid = str(uuid.uuid4())
                reg = f"KA-0{(i % 5) + 1}-MN-{4100 + i * 17}"
                bdowns = rng.choice([0, 0, 0, 1, 2])
                cur.execute(
                    """
                    INSERT INTO vehicles (id, reg_number, model, vehicle_kind, is_available, breakdown_count)
                    VALUES (%s, %s, %s, 'car', TRUE, %s)
                    """,
                    (vid, reg, model, bdowns),
                )
                vehicles.append({"id": vid, "reg_number": reg, "model": model, "vehicle_kind": "car"})

            for i, model in enumerate(scooter_models):
                vid = str(uuid.uuid4())
                reg = f"KA-0{(i % 4) + 1}-SC-{7200 + i * 23}"
                bdowns = rng.choice([0, 0, 1])
                cur.execute(
                    """
                    INSERT INTO vehicles (id, reg_number, model, vehicle_kind, is_available, breakdown_count)
                    VALUES (%s, %s, %s, 'scooter', TRUE, %s)
                    """,
                    (vid, reg, model, bdowns),
                )
                vehicles.append({"id": vid, "reg_number": reg, "model": model, "vehicle_kind": "scooter"})

            cars = [v for v in vehicles if v["vehicle_kind"] == "car"]
            scooters = [v for v in vehicles if v["vehicle_kind"] == "scooter"]

            # ----------------------------------------------------------------
            # 5. Leads (30 across all 4 stages; 8 converted will link to learners)
            # ----------------------------------------------------------------
            lead_stages = (["new"] * 70) + (["trial_booked"] * 45) + (["converted"] * 50) + (["lost"] * 45)
            rng.shuffle(lead_stages)
            lead_ids_converted = []
            for i, stage in enumerate(lead_stages):
                lid = str(uuid.uuid4())
                gender = rng.choice(["male", "female"])
                first = rng.choice(INDIAN_FIRST_MALE if gender == "male" else INDIAN_FIRST_FEMALE)
                name = f"{first} {rng.choice(INDIAN_LAST)}"
                phone = f"98100{i:05d}"
                source = rng.choice(LEAD_SOURCES)
                vwanted = rng.choice(["car", "scooter"])
                has_ll = rng.choice([True, False])
                pickup = f"{rng.randint(12, 480)}, {rng.choice(AREAS)}, Bengaluru"
                follow_up = now_ist + timedelta(days=rng.randint(-3, 7)) if stage in ("new", "trial_booked") else None
                notes = {
                    "new": "Requested callback about morning batch timings.",
                    "trial_booked": "Trial lesson requested near home pickup point.",
                    "converted": "Enrolled after completing consultation call.",
                    "lost": rng.choice(["Moved to another city.", "Budget mismatch.", "Joined competing school."]),
                }[stage]
                cur.execute(
                    """
                    INSERT INTO leads (id, full_name, phone, source, vehicle_wanted, has_ll, pickup_address, stage, follow_up_at, notes, created_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        lid, name, phone, source, vwanted, has_ll, pickup,
                        stage, follow_up, notes,
                        now_ist - timedelta(days=rng.randint(1, 60)),
                    ),
                )
                if stage == "converted":
                    lead_ids_converted.append((lid, name, phone, pickup, gender))

            # ----------------------------------------------------------------
            # 6. Learners (125) + Documents + Enrollments + Licence Tracking
            # ----------------------------------------------------------------
            licence_distribution = (
                (["docs_collected"] * 25)
                + (["ll_applied"] * 25)
                + (["ll_issued"] * 30)
                + (["waiting_30_days"] * 32)
                + (["test_booked"] * 35)
                + (["passed"] * 40)
                + (["failed"] * 18)
            )
            assert len(licence_distribution) == 205

            learners = []
            enrollments = []
            remaining_by_enr: dict[str, int] = {}

            used_progress_codes: set[str] = set()
            for i in range(205):
                progress_code = generate_progress_code(used_progress_codes)
                if i == 0:
                    lid = learner1_uid
                    lead_id = None
                    full_name = "Aarav Patel"
                    phone = "9800000004"
                    gender = "male"
                    address = "42, Indiranagar, Bengaluru"
                    guardian_name = "Hitesh Patel"
                    guardian_phone = "9800000005"
                    stage = "waiting_30_days"
                elif 1 <= i <= 8:
                    conv_lead = lead_ids_converted[i - 1]
                    lead_id = conv_lead[0]
                    full_name = conv_lead[1]
                    phone = conv_lead[2]
                    address = conv_lead[3]
                    gender = conv_lead[4]
                    guardian_name = f"{rng.choice(INDIAN_FIRST_MALE)} {full_name.split()[-1]}"
                    guardian_phone = f"97000{i:05d}"
                    stage = licence_distribution[i]
                    is_walk_in = i == 1
                    lid = insert_user(
                        None if is_walk_in else f"learner{i + 1}@school.local",
                        phone, full_name, "learner",
                        password_hash=None if is_walk_in else demo_hash,
                        assigned_by=office_uid,
                    )
                else:
                    lead_id = None
                    gender = rng.choice(["male", "female"])
                    first = rng.choice(INDIAN_FIRST_MALE if gender == "male" else INDIAN_FIRST_FEMALE)
                    last = rng.choice(INDIAN_LAST)
                    full_name = f"{first} {last}"
                    phone = f"98200{i:05d}"
                    address = f"{rng.randint(10, 950)}, {rng.choice(AREAS)}, Bengaluru"
                    guardian_name = f"{rng.choice(INDIAN_FIRST_MALE)} {last}" if rng.random() < 0.65 else None
                    guardian_phone = f"97000{i:05d}" if guardian_name else None
                    stage = licence_distribution[i]
                    is_walk_in = i == 9 or i % 7 == 0
                    lid = insert_user(
                        None if is_walk_in else f"learner{i + 1}@school.local",
                        phone, full_name, "learner",
                        password_hash=None if is_walk_in else demo_hash,
                        assigned_by=office_uid,
                    )

                dob = date(rng.randint(1982, 2007), rng.randint(1, 12), rng.randint(1, 28))
                docs_complete = stage not in ("docs_collected",) or rng.choice([True, False])
                created_at = now_ist - timedelta(days=rng.randint(5, 120))

                cur.execute(
                    """
                    INSERT INTO learner_profiles (
                        user_id, lead_id, address, dob, gender, docs_complete,
                        guardian_name, guardian_phone, progress_code, share_version
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 1)
                    """,
                    (
                        lid, lead_id, address, dob, gender, docs_complete,
                        guardian_name, guardian_phone, progress_code,
                    ),
                )
                if lead_id:
                    cur.execute(
                        "UPDATE leads SET converted_learner_id = %s WHERE id = %s",
                        (lid, lead_id),
                    )

                learners.append({"id": lid, "full_name": full_name, "gender": gender, "stage": stage})

                # Documents
                doc_types = ["aadhaar", "address_proof", "photo"]
                if stage not in ("docs_collected",):
                    doc_types.append("medical_form_1a")
                if stage in ("ll_issued", "waiting_30_days", "test_booked", "passed", "failed"):
                    doc_types.append("ll_copy")
                for dt in doc_types:
                    cur.execute(
                        """
                        INSERT INTO documents (id, learner_id, doc_type, file_path, verified, uploaded_at)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        """,
                        (
                            str(uuid.uuid4()), lid, dt,
                            f"uploads/learners/{lid}/{dt}.pdf",
                            stage != "docs_collected",
                            created_at + timedelta(days=1),
                        ),
                    )

                # Enrollment (ensure learner 1 gets Car Learner)
                if i == 0:
                    course = courses[0]
                else:
                    course = rng.choices(courses, weights=[50, 25, 15, 10], k=1)[0]
                eid = str(uuid.uuid4())
                cur.execute(
                    """
                    INSERT INTO enrollments (id, learner_id, course_id, total_lessons, lessons_remaining, signature_path, enrolled_pdf_path, status, enrolled_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, 'active', %s)
                    """,
                    (
                        eid, lid, course["id"], course["total_lessons"], course["total_lessons"],
                        f"uploads/signatures/{eid}.png", f"uploads/enrollments/{eid}.pdf",
                        created_at,
                    ),
                )
                enrollments.append({
                    "id": eid, "learner_id": lid, "course": course,
                    "enrolled_at": created_at,
                })
                remaining_by_enr[eid] = course["total_lessons"]

                # Licence tracking (trigger computes earliest_test_date & ll_expiry_date)
                ll_number = None
                ll_issued_date = None
                test_date = None
                test_vehicle_id = None
                attempt_count = 0

                if stage in ("ll_issued", "waiting_30_days", "test_booked", "passed", "failed"):
                    ll_number = f"KA01-2026-{100000 + i}"

                if stage == "ll_issued":
                    ll_issued_date = today - timedelta(days=rng.randint(1, 10))
                elif stage == "waiting_30_days":
                    ll_issued_date = today - timedelta(days=rng.randint(11, 28))
                elif stage == "test_booked":
                    ll_issued_date = today - timedelta(days=rng.randint(35, 90))
                    # Trigger requires test_date >= ll_issued_date + 30 days
                    test_date = max(today + timedelta(days=rng.randint(2, 20)), ll_issued_date + timedelta(days=32))
                    pool = scooters if course["vehicle_kind"] == "scooter" else cars
                    test_vehicle_id = rng.choice(pool)["id"]
                elif stage == "passed":
                    ll_issued_date = today - timedelta(days=rng.randint(60, 140))
                    test_date = ll_issued_date + timedelta(days=rng.randint(35, 55))
                    pool = scooters if course["vehicle_kind"] == "scooter" else cars
                    test_vehicle_id = rng.choice(pool)["id"]
                    attempt_count = 1 if rng.random() < 0.78 else 2
                elif stage == "failed":
                    ll_issued_date = today - timedelta(days=rng.randint(50, 110))
                    test_date = ll_issued_date + timedelta(days=rng.randint(35, 50))
                    pool = scooters if course["vehicle_kind"] == "scooter" else cars
                    test_vehicle_id = rng.choice(pool)["id"]
                    attempt_count = rng.choice([1, 2])

                cur.execute(
                    """
                    INSERT INTO licence_tracking (id, learner_id, stage, ll_number, ll_issued_date, test_date, test_vehicle_id, attempt_count)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), lid, stage, ll_number, ll_issued_date, test_date, test_vehicle_id, attempt_count),
                )

            # ----------------------------------------------------------------
            # 7. Conflict-free Lessons (360+ across past 21 days & next 10 days)
            # ----------------------------------------------------------------
            inst_busy: dict[str, list[tuple[datetime, datetime]]] = {inst["id"]: [] for inst in instructors}
            veh_busy: dict[str, list[tuple[datetime, datetime]]] = {v["id"]: [] for v in vehicles}

            def candidate_starts(shift_start: time, shift_end: time, duration_min: int) -> list[time]:
                starts = []
                cur_dt = datetime.combine(today, shift_start)
                end_dt = datetime.combine(today, shift_end)
                step = timedelta(minutes=duration_min)
                while cur_dt + step <= end_dt:
                    starts.append(cur_dt.time())
                    cur_dt += step
                return starts

            created_lessons = []
            completed_lessons = []

            def try_schedule_lesson(day: date, status: str, enrollment: dict, is_extra: bool = False) -> bool:
                vkind = enrollment["course"]["vehicle_kind"]
                if vkind is None:
                    vkind = rng.choice(["car", "scooter"])
                dur = 45 if vkind == "car" else 30
                veh_pool = cars if vkind == "car" else scooters
                enr_id = enrollment["id"]
                if not is_extra and status != "cancelled" and remaining_by_enr[enr_id] <= 0:
                    return False

                for _ in range(25):
                    inst = rng.choice(instructors)
                    veh = rng.choice(veh_pool)
                    starts = candidate_starts(inst["shift_start"], inst["shift_end"], dur)
                    if not starts:
                        continue
                    start_t = rng.choice(starts)
                    s_dt, e_dt, slot_lit = build_slot(day, start_t, dur)

                    # Only active statuses enforce overlap in DB, but avoid overlapping past lessons too
                    if has_overlap(inst_busy[inst["id"]], s_dt, e_dt) or has_overlap(veh_busy[veh["id"]], s_dt, e_dt):
                        continue

                    lesson_id = str(uuid.uuid4())
                    cur.execute(
                        """
                        INSERT INTO lessons (id, enrollment_id, learner_id, instructor_id, vehicle_id, vehicle_kind, slot, status, home_pickup, is_extra_lesson, created_at)
                        VALUES (%s, %s, %s, %s, %s, %s, %s::tstzrange, %s, %s, %s, %s)
                        """,
                        (
                            lesson_id, enr_id, enrollment["learner_id"], inst["id"], veh["id"],
                            vkind, slot_lit, status, rng.random() < 0.25, is_extra,
                            min(now_ist, s_dt - timedelta(days=2)),
                        ),
                    )
                    if status != "cancelled":
                        inst_busy[inst["id"]].append((s_dt, e_dt))
                        veh_busy[veh["id"]].append((s_dt, e_dt))
                        if not is_extra:
                            remaining_by_enr[enr_id] -= 1

                    rec = {
                        "id": lesson_id, "enrollment_id": enr_id,
                        "learner_id": enrollment["learner_id"],
                        "instructor_id": inst["id"], "vehicle_id": veh["id"],
                        "vehicle_kind": vkind, "start_dt": s_dt, "end_dt": e_dt,
                        "status": status,
                    }
                    created_lessons.append(rec)
                    if status == "completed":
                        completed_lessons.append(rec)
                    return True
                return False

            # Guarantee demo learner #1 has several completed + upcoming lessons
            for d_off in (-10, -7, -4, -2):
                try_schedule_lesson(today + timedelta(days=d_off), "completed", enrollments[0])
            for d_off in (1, 3, 5):
                try_schedule_lesson(today + timedelta(days=d_off), "scheduled", enrollments[0])

            # Past 21 days: completed, cancelled, late_cancelled
            past_targets = (["completed"] * 256) + (["cancelled"] * 12) + (["late_cancelled"] * 8)
            rng.shuffle(past_targets)
            for st in past_targets:
                day = today - timedelta(days=rng.randint(1, 21))
                enr = rng.choice(enrollments)
                try_schedule_lesson(day, st, enr, is_extra=(st == "completed" and rng.random() < 0.05))

            # Upcoming 10 days: scheduled & a few reassigned
            future_targets = (["scheduled"] * 76) + (["reassigned"] * 4)
            rng.shuffle(future_targets)
            for st in future_targets:
                day = today + timedelta(days=rng.randint(1, 10))
                enr = rng.choice(enrollments)
                try_schedule_lesson(day, st, enr, is_extra=(rng.random() < 0.04))

            # ----------------------------------------------------------------
            # 8. Lesson Notes (for ~200 completed lessons)
            # ----------------------------------------------------------------
            for les in completed_lessons[:200]:
                skill_src = SKILLS_CAR if les["vehicle_kind"] == "car" else SKILLS_SCOOTER
                skills = rng.sample(skill_src, k=rng.randint(2, 4))
                cur.execute(
                    """
                    INSERT INTO lesson_notes (id, lesson_id, instructor_id, learner_id, client_id, skills_practised, rating, notes, created_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()), les["id"], les["instructor_id"], les["learner_id"],
                        str(uuid.uuid4()), Json(skills), rng.choices([2, 3, 4, 5], weights=[5, 20, 40, 35], k=1)[0],
                        rng.choice(LESSON_NOTE_TEMPLATES),
                        les["end_dt"] + timedelta(minutes=10),
                    ),
                )

            # ----------------------------------------------------------------
            # 9. Payments & GST Invoices (18% GST on school fee, RTO pass-through)
            # ----------------------------------------------------------------
            for idx, enr in enumerate(enrollments):
                course = enr["course"]
                cat = "refresher" if course["name"] == "Refresher" else "course_fee"
                if idx < 110:
                    # Full payment
                    school_fee = q2(course["fee_amount"])
                    gst_amt = q2(school_fee * Decimal("0.18"))
                    rto_fee = q2(course["rto_fee_amount"])
                elif idx < 120:
                    # Partial payment (50% of school fee + GST) -> shows in v_outstanding_dues
                    school_fee = q2(course["fee_amount"] * Decimal("0.50"))
                    gst_amt = q2(school_fee * Decimal("0.18"))
                    rto_fee = Decimal("0.00")
                else:
                    # Unpaid enrollment -> shows in v_outstanding_dues
                    continue

                total_amt = q2(school_fee + gst_amt + rto_fee)
                paid_at = enr["enrolled_at"] + timedelta(hours=rng.randint(1, 72))
                pid = str(uuid.uuid4())
                mode = rng.choices(PAYMENT_MODES, weights=[55, 25, 20], k=1)[0]
                ref = f"TXN{202600000 + idx}" if mode != "cash" else None

                cur.execute(
                    """
                    INSERT INTO payments (id, enrollment_id, learner_id, amount, category, mode, reference_no, status, paid_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, 'paid', %s)
                    """,
                    (pid, enr["id"], enr["learner_id"], total_amt, cat, mode, ref, paid_at),
                )
                cur.execute(
                    """
                    INSERT INTO invoices (id, payment_id, learner_id, school_fee, gst_amount, rto_fee, total_amount, pdf_path, issued_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), pid, enr["learner_id"], school_fee, gst_amt, rto_fee, total_amt, f"uploads/invoices/{pid}.pdf", paid_at),
                )

            # 15 extra-lesson payments
            for j in range(15):
                enr = rng.choice(enrollments[:100])
                school_fee = q2(enr["course"]["extra_lesson_fee"])
                gst_amt = q2(school_fee * Decimal("0.18"))
                total_amt = q2(school_fee + gst_amt)
                pid = str(uuid.uuid4())
                paid_at = now_ist - timedelta(days=rng.randint(1, 20))
                cur.execute(
                    """
                    INSERT INTO payments (id, enrollment_id, learner_id, amount, category, mode, reference_no, status, paid_at)
                    VALUES (%s, %s, %s, %s, 'extra_lesson', %s, %s, 'paid', %s)
                    """,
                    (pid, enr["id"], enr["learner_id"], total_amt, rng.choice(PAYMENT_MODES), f"EXT{j:05d}", paid_at),
                )
                cur.execute(
                    """
                    INSERT INTO invoices (id, payment_id, learner_id, school_fee, gst_amount, rto_fee, total_amount, pdf_path, issued_at)
                    VALUES (%s, %s, %s, %s, %s, 0.00, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), pid, enr["learner_id"], school_fee, gst_amt, total_amt, f"uploads/invoices/{pid}.pdf", paid_at),
                )

            # ----------------------------------------------------------------
            # 10. Vehicle Documents (several expiring within 15 days)
            # ----------------------------------------------------------------
            expiring_slots = 0
            for v_idx, v in enumerate(vehicles):
                for dt_idx, doc_type in enumerate(("insurance", "puc", "fitness", "rc")):
                    if doc_type in ("insurance", "puc") and expiring_slots < 8 and (v_idx + dt_idx) % 2 == 0:
                        expiry = today + timedelta(days=rng.randint(2, 14))
                        expiring_slots += 1
                    elif doc_type == "rc":
                        expiry = today + timedelta(days=rng.randint(400, 1800))
                    else:
                        expiry = today + timedelta(days=rng.randint(45, 340))
                    cur.execute(
                        """
                        INSERT INTO vehicle_documents (id, vehicle_id, doc_type, doc_number, expiry_date, file_path)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        """,
                        (
                            str(uuid.uuid4()), v["id"], doc_type,
                            f"{doc_type[:3].upper()}-{v_idx:02d}-{rng.randint(10000, 99999)}",
                            expiry, f"uploads/vehicles/{v['id']}/{doc_type}.pdf",
                        ),
                    )

            # ----------------------------------------------------------------
            # 11. Vehicle Costs (fuel, service, repair, tyre)
            # ----------------------------------------------------------------
            for v in vehicles:
                is_car = v["vehicle_kind"] == "car"
                for _ in range(rng.randint(12, 14)):
                    ctype = rng.choices(["fuel", "service", "repair", "tyre"], weights=[55, 25, 12, 8], k=1)[0]
                    if ctype == "fuel":
                        amt = q2(rng.uniform(1800, 4200) if is_car else rng.uniform(350, 900))
                        desc = "Monthly fuel refill"
                    elif ctype == "service":
                        amt = q2(rng.uniform(3200, 6500) if is_car else rng.uniform(900, 1800))
                        desc = "Periodic maintenance & oil change"
                    elif ctype == "repair":
                        amt = q2(rng.uniform(1500, 5500) if is_car else rng.uniform(500, 1600))
                        desc = "Clutch/brake adjustment and wear-part replacement"
                    else:
                        amt = q2(rng.uniform(3500, 5200) if is_car else rng.uniform(1100, 1700))
                        desc = "Tyre replacement"
                    cur.execute(
                        """
                        INSERT INTO vehicle_costs (id, vehicle_id, cost_type, amount, description, incurred_on)
                        VALUES (%s, %s, %s, %s, %s, %s)
                        """,
                        (str(uuid.uuid4()), v["id"], ctype, amt, desc, today - timedelta(days=rng.randint(2, 90))),
                    )

            # ----------------------------------------------------------------
            # 12. Fines (5 matched to real lessons via trace_fine_driver)
            # ----------------------------------------------------------------
            fine_reasons = [
                ("Signal jump at MG Road junction", Decimal("1000.00")),
                ("Over-speeding on Outer Ring Road", Decimal("1500.00")),
                ("Improper lane change near Silk Board", Decimal("500.00")),
                ("No-parking zone stoppage near Indiranagar Metro", Decimal("500.00")),
                ("Crossing stop line at red signal", Decimal("1000.00")),
            ]
            for les, (reason, amt) in zip(completed_lessons[:5], fine_reasons):
                fine_time = les["start_dt"] + timedelta(minutes=12)
                cur.execute(
                    "SELECT lesson_id FROM trace_fine_driver(%s, %s)",
                    (les["vehicle_id"], fine_time),
                )
                row = cur.fetchone()
                matched_id = row[0] if row else None
                cur.execute(
                    """
                    INSERT INTO fines (id, vehicle_id, fine_time, amount, reason, matched_lesson_id)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), les["vehicle_id"], fine_time, amt, reason, matched_id),
                )

            # ----------------------------------------------------------------
            # 13. Notifications
            # ----------------------------------------------------------------
            notif_seed = [
                (owner_uid, "doc_expiry", "8 vehicle documents are expiring within the next 15 days."),
                (owner_uid, "fine_alert", "5 traffic fines logged and traced to scheduled sessions."),
                (office_uid, "lead_followup", "10 new leads are awaiting follow-up callbacks today."),
                (office_uid, "doc_expiry", "Action needed: renew PUC/Insurance for vehicles expiring soon."),
                (instructor1_uid, "schedule_update", "Your morning batch for tomorrow is fully booked (06:00–13:00 IST)."),
                (learner1_uid, "lesson_reminder", "Reminder: Your upcoming Car Learner lesson is scheduled tomorrow."),
                (learner1_uid, "ll_reminder", "Your 30-day Learner's Licence waiting period will complete soon."),
            ]
            for uid, ntype, msg in notif_seed:
                cur.execute(
                    """
                    INSERT INTO notifications (id, user_id, type, message, channel, created_at)
                    VALUES (%s, %s, %s, %s, 'in_app', %s)
                    """,
                    (str(uuid.uuid4()), uid, ntype, msg, now_ist - timedelta(hours=rng.randint(1, 72))),
                )
            for i in range(12):
                uid = rng.choice([owner_uid, office_uid, instructor1_uid, learner1_uid])
                cur.execute(
                    """
                    INSERT INTO notifications (id, user_id, type, message, channel, read_at, created_at)
                    VALUES (%s, %s, %s, %s, 'in_app', %s, %s)
                    """,
                    (
                        str(uuid.uuid4()), uid, "system",
                        f"Daily summary report #{i + 1} is available in the dashboard.",
                        now_ist - timedelta(days=rng.randint(0, 5)),
                        now_ist - timedelta(days=rng.randint(1, 14)),
                    ),
                )

            # ----------------------------------------------------------------
            # 14. Test Questions (40 Indian road-sign & traffic-rule MCQs)
            # ----------------------------------------------------------------
            for q_text, opts, correct_idx, category in TEST_QUESTIONS:
                cur.execute(
                    """
                    INSERT INTO test_questions (id, question_text, options, correct_option_index, category, image_url)
                    VALUES (%s, %s, %s, %s, %s, NULL)
                    """,
                    (str(uuid.uuid4()), q_text, Json(opts), correct_idx, category),
                )

            # ----------------------------------------------------------------
            # 15. Test Attempts (40 sample attempts)
            # ----------------------------------------------------------------
            for lr in learners[:40]:
                total_q = 20
                score = rng.randint(10, 20)
                cur.execute(
                    """
                    INSERT INTO test_attempts (id, learner_id, score, total_questions, passed_readiness, attempted_at)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()), lr["id"], score, total_q, score >= 14,
                        now_ist - timedelta(days=rng.randint(1, 30)),
                    ),
                )

            # ----------------------------------------------------------------
            # 16. Audit Log (sample entries)
            # ----------------------------------------------------------------
            audit_events = [
                (owner_uid, "seed_initialized", "system", None, {"version": "1.0"}),
                (office_uid, "lead_converted", "lead", lead_ids_converted[0][0], {"source": "consultation"}),
                (office_uid, "payment_recorded", "enrollment", enrollments[0]["id"], {"mode": "upi"}),
                (instructor1_uid, "note_synced", "learner", learners[0]["id"], {"offline_sync": True}),
            ]
            for actor, action, etype, eid, payload in audit_events:
                cur.execute(
                    """
                    INSERT INTO audit_log (id, actor_user_id, action, entity_type, entity_id, payload)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), actor, action, etype, eid, Json(payload)),
                )

            # ----------------------------------------------------------------
            # 17. Top-up operational tables to guarantee >= 200 rows each
            # ----------------------------------------------------------------
            def _count(tbl: str) -> int:
                cur.execute(f"SELECT COUNT(*) FROM {tbl}")
                return int(cur.fetchone()[0])

            # Ensure vehicle_documents >= 205 (add historical/renewal policy docs)
            doc_types_pool = ["insurance", "puc", "fitness", "rc"]
            vd_idx = 0
            while _count("vehicle_documents") < 205:
                v = vehicles[vd_idx % len(vehicles)]
                dtype = doc_types_pool[vd_idx % len(doc_types_pool)]
                yr = 2022 + (vd_idx // max(1, len(vehicles))) % 4
                expiry = date(yr, rng.randint(1, 12), rng.randint(1, 28))
                cur.execute(
                    """
                    INSERT INTO vehicle_documents (id, vehicle_id, doc_type, doc_number, expiry_date, file_path)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()), v["id"], f"{dtype}_renewal_{vd_idx + 1}",
                        f"DOC-{dtype.upper()}-{yr}-{vd_idx + 1001}",
                        expiry, f"uploads/vehicles/{v['id']}/{dtype}_renewal_{vd_idx + 1}.pdf",
                    ),
                )
                vd_idx += 1

            # Ensure fines >= 200 (traced to completed lessons where possible)
            extra_fine_reasons = [
                ("Signal jump at MG Road junction", Decimal("1000.00")),
                ("Over-speeding on Outer Ring Road", Decimal("1500.00")),
                ("Improper lane change near Silk Board", Decimal("500.00")),
                ("No-parking zone stoppage", Decimal("500.00")),
                ("Crossing stop line at red signal", Decimal("1000.00")),
                ("Failure to yield at zebra crossing", Decimal("750.00")),
                ("Driving without L-board sticker visible", Decimal("500.00")),
            ]
            f_count = _count("fines")
            f_idx = 0
            while f_count + f_idx < 205:
                les = completed_lessons[f_idx % len(completed_lessons)]
                reason, amt = extra_fine_reasons[f_idx % len(extra_fine_reasons)]
                fine_time = les["start_dt"] + timedelta(minutes=rng.randint(5, 25))
                cur.execute(
                    "SELECT lesson_id FROM trace_fine_driver(%s, %s)",
                    (les["vehicle_id"], fine_time),
                )
                mrow = cur.fetchone()
                matched_id = mrow[0] if mrow else les["id"]
                cur.execute(
                    """
                    INSERT INTO fines (id, vehicle_id, fine_time, amount, reason, matched_lesson_id)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), les["vehicle_id"], fine_time, amt, f"{reason} (#{f_idx + 1})", matched_id),
                )
                f_idx += 1

            # Ensure notifications >= 210
            n_count = _count("notifications")
            n_idx = 0
            notif_users = [owner_uid, office_uid, instructor1_uid, learner1_uid] + [lr["id"] for lr in learners[:40]]
            notif_types = ["lesson_reminder", "ll_reminder", "lead_followup", "doc_expiry", "payment_receipt", "system"]
            while n_count + n_idx < 210:
                uid = notif_users[n_idx % len(notif_users)]
                ntype = notif_types[n_idx % len(notif_types)]
                cur.execute(
                    """
                    INSERT INTO notifications (id, user_id, type, message, channel, read_at, created_at)
                    VALUES (%s, %s, %s, %s, 'in_app', %s, %s)
                    """,
                    (
                        str(uuid.uuid4()), uid, ntype,
                        f"Automated notification #{n_idx + 1}: {ntype.replace('_', ' ').title()} update.",
                        now_ist - timedelta(days=rng.randint(0, 7)) if n_idx % 2 == 0 else None,
                        now_ist - timedelta(hours=rng.randint(1, 240)),
                    ),
                )
                n_idx += 1

            # Ensure test_questions >= 200
            tq_count = _count("test_questions")
            tq_idx = 0
            while tq_count + tq_idx < 200:
                base_q, base_opts, base_correct, base_cat = TEST_QUESTIONS[tq_idx % len(TEST_QUESTIONS)]
                cur.execute(
                    """
                    INSERT INTO test_questions (id, question_text, options, correct_option_index, category, image_url)
                    VALUES (%s, %s, %s, %s, %s, NULL)
                    """,
                    (
                        str(uuid.uuid4()),
                        f"[Practice Set {tq_idx // len(TEST_QUESTIONS) + 2}] {base_q}",
                        Json(base_opts),
                        base_correct,
                        base_cat,
                    ),
                )
                tq_idx += 1

            # Ensure test_attempts >= 210
            ta_count = _count("test_attempts")
            ta_idx = 0
            while ta_count + ta_idx < 210:
                lr = learners[ta_idx % len(learners)]
                total_q = 20
                score = rng.randint(10, 20)
                cur.execute(
                    """
                    INSERT INTO test_attempts (id, learner_id, score, total_questions, passed_readiness, attempted_at)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()), lr["id"], score, total_q, score >= 14,
                        now_ist - timedelta(days=rng.randint(1, 60)),
                    ),
                )
                ta_idx += 1

            # Ensure payments & invoices >= 205 (respecting invoices_total_matches_parts)
            p_count = _count("payments")
            p_idx = 0
            while p_count + p_idx < 205:
                enr = enrollments[p_idx % len(enrollments)]
                pid = str(uuid.uuid4())
                school_fee = q2(rng.choice([1500, 2000, 2500, 3000]))
                gst_amt = q2(school_fee * Decimal("0.18"))
                rto_fee = q2(0)
                total_amt = q2(school_fee + gst_amt + rto_fee)
                mode = PAYMENT_MODES[p_idx % len(PAYMENT_MODES)]
                paid_at = now_ist - timedelta(days=rng.randint(1, 90))
                cur.execute(
                    """
                    INSERT INTO payments (id, enrollment_id, learner_id, amount, category, mode, reference_no, status, paid_at)
                    VALUES (%s, %s, %s, %s, 'course_fee', %s, %s, 'paid', %s)
                    """,
                    (pid, enr["id"], enr["learner_id"], total_amt, mode, f"REF-SEED-{p_idx + 1001}", paid_at),
                )
                cur.execute(
                    """
                    INSERT INTO invoices (id, payment_id, learner_id, school_fee, gst_amount, rto_fee, total_amount, pdf_path, issued_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        str(uuid.uuid4()), pid, enr["learner_id"],
                        school_fee, gst_amt, rto_fee, total_amt,
                        f"uploads/invoices/{pid}.pdf", paid_at,
                    ),
                )
                p_idx += 1

            # Ensure audit_log >= 210
            al_count = _count("audit_log")
            al_idx = 0
            audit_actions = [
                ("lesson_booked", "lesson"),
                ("payment_recorded", "enrollment"),
                ("note_synced", "learner"),
                ("lead_updated", "lead"),
                ("licence_updated", "learner"),
            ]
            while al_count + al_idx < 210:
                action, etype = audit_actions[al_idx % len(audit_actions)]
                actor = rng.choice([owner_uid, office_uid, instructor1_uid])
                eid = learners[al_idx % len(learners)]["id"]
                cur.execute(
                    """
                    INSERT INTO audit_log (id, actor_user_id, action, entity_type, entity_id, payload)
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    (str(uuid.uuid4()), actor, action, etype, eid, Json({"seq": al_idx + 1, "source": "seed"})),
                )
                al_idx += 1

            tq_total = _count("test_questions")
        conn.commit()
        print("Seed completed successfully.")
        print(f"  Courses:         {len(courses)}")
        print(f"  Instructors:     {len(instructors)}")
        print(f"  Vehicles:        {len(vehicles)} ({len(cars)} cars, {len(scooters)} scooters)")
        print(f"  Leads:           {len(lead_stages)}")
        print(f"  Learners:        {len(learners)}")
        print(f"  Lessons:         {len(created_lessons)} ({len(completed_lessons)} completed)")
        print(f"  Test questions:  {tq_total}")
        print("  Demo password:   demo123")
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    main()

