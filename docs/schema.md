# Driving School Management System — Database Schema Reference

Target: **PostgreSQL 16** (`postgres:16-alpine`), extensions `btree_gist` and `pg_stat_statements`.
All primary keys are `UUID` (`gen_random_uuid()`), timestamps are `TIMESTAMPTZ`, and operational hours are evaluated in `Asia/Kolkata` (IST).

---

## Demo Logins (seeded by `db/seed.py`)

Password for all demo accounts: `demo123` (bcrypt-hashed).

| Email | Role | Linked Domain Entity |
| --- | --- | --- |
| `owner@school.local` | `owner` | Owner dashboard & analytics |
| `office@school.local` | `office` | Front-desk CRM, billing, scheduling |
| `instructor1@school.local` | `instructor` | First instructor (`Vikram Sharma`, morning shift) |
| `learner1@school.local` | `learner` | First learner (`Aarav Patel`) |
| `parent1@school.local` | `parent` | Parent of `Aarav Patel` |

---

## Enums

| Enum | Allowed Values |
| --- | --- |
| `user_role` | `'learner'`, `'parent'`, `'instructor'`, `'office'`, `'owner'` |
| `vehicle_type` | `'car'`, `'scooter'` |
| `lesson_status` | `'scheduled'`, `'completed'`, `'cancelled'`, `'late_cancelled'`, `'reassigned'` |
| `lead_stage` | `'new'`, `'trial_booked'`, `'converted'`, `'lost'` |
| `licence_stage` | `'docs_collected'`, `'ll_applied'`, `'ll_issued'`, `'waiting_30_days'`, `'test_booked'`, `'passed'`, `'failed'` |
| `payment_mode` | `'cash'`, `'card'`, `'upi'` |
| `revenue_category` | `'course_fee'`, `'extra_lesson'`, `'licence_service'`, `'refresher'` |

---

## Error Code Mapping (Backend API Contract)

FastAPI should translate PostgreSQL `SQLSTATE` errors into clean, predictable HTTP responses for the Frontend:

| PostgreSQL `SQLSTATE` | Constraint / Trigger | HTTP Status | API Error Code | Meaning / User Message |
| --- | --- | --- | --- | --- |
| `23P01` (`exclusion_violation`) | `no_instructor_overlap`, `no_vehicle_overlap` | `409 Conflict` | `SLOT_TAKEN` | Instructor or vehicle is already booked for an overlapping slot. Refresh free slots and pick another time. |
| `23505` (`unique_violation`) | `users.email`, `users.phone`, `vehicles.reg_number`, `lesson_notes.lesson_id`, `lesson_notes.client_id`, `licence_tracking.learner_id`, `invoices.payment_id` | `409 Conflict` | `DUPLICATE_RESOURCE` | Record already exists. For `lesson_notes.client_id`, treat as idempotent offline PWA sync success (`200 OK`). |
| `23514` (`check_violation`) | `lessons_slot_within_ist_hours` | `422 Unprocessable Entity` | `OUTSIDE_OPERATING_HOURS` | Lesson must fall on a single IST calendar day between `06:00` and `20:00`. |
| `23514` (`check_violation`) | `lessons_slot_duration` | `422 Unprocessable Entity` | `INVALID_SLOT_DURATION` | Duration must be exactly 45 minutes for `car` and 30 minutes for `scooter`. |
| `23514` (`check_violation`) | `lessons_slot_canonical` | `422 Unprocessable Entity` | `INVALID_SLOT_RANGE` | Slot must be a bounded half-open range `[start, end)`. |
| `23514` (`check_violation`) | `fn_adjust_enrollment_lessons` | `409 Conflict` | `NO_LESSONS_REMAINING` | Enrollment has 0 remaining lesson credits; book as `is_extra_lesson = true` or collect extra-lesson payment. |
| `23514` (`check_violation`) | `fn_licence_tracking_rules` | `422 Unprocessable Entity` | `LL_WAITING_RULE_VIOLATION` | Cannot book test before `earliest_test_date` (`ll_issued_date + 30 days`) or without `ll_issued_date`. |
| `23514` (`check_violation`) | `invoices_total_matches_parts` | `422 Unprocessable Entity` | `INVALID_INVOICE_TOTAL` | `total_amount` must equal `school_fee + gst_amount + rto_fee`. |
| `23503` (`foreign_key_violation`) | Any FK constraint | `400 Bad Request` / `404 Not Found` | `INVALID_REFERENCE` | Referenced entity does not exist or cannot be deleted while referenced. |

---

## Tables (20)

### 1. `users`
Authentication and RBAC accounts for all roles.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK, `gen_random_uuid()` |
| `email` | `TEXT` | `NOT NULL UNIQUE` |
| `phone` | `TEXT` | `NOT NULL UNIQUE` |
| `password_hash` | `TEXT` | `NOT NULL` (bcrypt) |
| `full_name` | `TEXT` | `NOT NULL` |
| `role` | `user_role` | `NOT NULL` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 2. `leads`
Pre-enrollment CRM enquiries.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `full_name` | `TEXT` | `NOT NULL` |
| `phone` | `TEXT` | `NOT NULL` (indexed: `idx_leads_phone`) |
| `source` | `TEXT` | Nullable (`walk_in`, `google`, `instagram`, `referral`, etc.) |
| `vehicle_wanted` | `vehicle_type` | Nullable |
| `has_ll` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `pickup_address` | `TEXT` | Nullable |
| `stage` | `lead_stage` | `NOT NULL DEFAULT 'new'` |
| `follow_up_at` | `TIMESTAMPTZ` | Nullable |
| `notes` | `TEXT` | Nullable |
| `converted_learner_id` | `UUID` | Nullable FK → `learners(id)` `ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 3. `learners`
Enrolled student profiles.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | Nullable FK → `users(id)` `ON DELETE SET NULL` |
| `parent_user_id` | `UUID` | Nullable FK → `users(id)` `ON DELETE SET NULL` |
| `lead_id` | `UUID` | Nullable FK → `leads(id)` `ON DELETE SET NULL` |
| `full_name` | `TEXT` | `NOT NULL` (indexed with `phone`: `idx_learners_full_name_phone`) |
| `phone` | `TEXT` | `NOT NULL` |
| `address` | `TEXT` | Nullable |
| `dob` | `DATE` | Nullable |
| `gender` | `TEXT` | Nullable |
| `docs_complete` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 4. `documents`
Uploaded learner KYC & licensing documents.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `learner_id` | `UUID` | `NOT NULL` FK → `learners(id)` `ON DELETE CASCADE` |
| `doc_type` | `TEXT` | `NOT NULL` (`aadhaar`, `address_proof`, `photo`, `medical_form_1a`, `ll_copy`) |
| `file_path` | `TEXT` | `NOT NULL` |
| `verified` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `uploaded_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 5. `courses`
Course catalog. `vehicle_kind` is `NULL` for combo courses (Car + Scooter).

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `name` | `TEXT` | `NOT NULL UNIQUE` |
| `vehicle_kind` | `vehicle_type` | Nullable (`NULL` = Combo Car+Scooter) |
| `total_lessons` | `INT` | `NOT NULL CHECK (> 0)` |
| `fee_amount` | `NUMERIC(10,2)` | `NOT NULL CHECK (>= 0)` (excl. GST & RTO) |
| `rto_fee_amount` | `NUMERIC(10,2)` | `NOT NULL DEFAULT 0 CHECK (>= 0)` (GST-exempt pass-through) |
| `extra_lesson_fee` | `NUMERIC(10,2)` | `NOT NULL DEFAULT 450.00 CHECK (>= 0)` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |

### 6. `enrollments`
Learner course enrollments and remaining lesson balance.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `learner_id` | `UUID` | `NOT NULL` FK → `learners(id)` `ON DELETE CASCADE` |
| `course_id` | `UUID` | `NOT NULL` FK → `courses(id)` `ON DELETE RESTRICT` |
| `total_lessons` | `INT` | `NOT NULL CHECK (> 0)` |
| `lessons_remaining` | `INT` | `NOT NULL CHECK (0 <= lessons_remaining <= total_lessons)` (auto-updated by trigger) |
| `signature_path` | `TEXT` | Nullable |
| `enrolled_pdf_path` | `TEXT` | Nullable |
| `status` | `TEXT` | `NOT NULL DEFAULT 'active' CHECK IN ('active','completed','cancelled','paused')` |
| `enrolled_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 7. `instructors`
Instructor profiles, shift hours (IST), and hourly rates.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | Nullable FK → `users(id)` `ON DELETE SET NULL` |
| `full_name` | `TEXT` | `NOT NULL` |
| `phone` | `TEXT` | `NOT NULL` |
| `gender` | `TEXT` | Nullable (used by `find_free_slots` woman-instructor filter) |
| `shift_start` | `TIME` | `NOT NULL` |
| `shift_end` | `TIME` | `NOT NULL` (`shift_end > shift_start`) |
| `hourly_rate` | `NUMERIC(10,2)` | `NOT NULL CHECK (>= 0)` |
| `is_available` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |

### 8. `vehicles`
Fleet inventory.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `reg_number` | `TEXT` | `NOT NULL UNIQUE` |
| `model` | `TEXT` | `NOT NULL` |
| `vehicle_kind` | `vehicle_type` | `NOT NULL` |
| `is_available` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `breakdown_count` | `INT` | `NOT NULL DEFAULT 0 CHECK (>= 0)` |

### 9. `lessons`
Core scheduling table with database-enforced conflict prevention via GiST exclusion constraints.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `enrollment_id` | `UUID` | Nullable FK → `enrollments(id)` `ON DELETE SET NULL` |
| `learner_id` | `UUID` | `NOT NULL` FK → `learners(id)` `ON DELETE CASCADE` (indexed: `idx_lessons_learner_id`) |
| `instructor_id` | `UUID` | `NOT NULL` FK → `instructors(id)` `ON DELETE RESTRICT` |
| `vehicle_id` | `UUID` | `NOT NULL` FK → `vehicles(id)` `ON DELETE RESTRICT` |
| `vehicle_kind` | `vehicle_type` | `NOT NULL` |
| `slot` | `TSTZRANGE` | `NOT NULL`, canonical `[start, end)`, 06:00–20:00 IST same day, 45m car / 30m scooter |
| `status` | `lesson_status` | `NOT NULL DEFAULT 'scheduled'` |
| `home_pickup` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `is_extra_lesson` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

Constraints & Indexes:
- `no_instructor_overlap`: `EXCLUDE USING gist (instructor_id WITH =, slot WITH &&) WHERE (status IN ('scheduled', 'reassigned'))`
- `no_vehicle_overlap`: `EXCLUDE USING gist (vehicle_id WITH =, slot WITH &&) WHERE (status IN ('scheduled', 'reassigned'))`
- `idx_lessons_instructor_slot` (full GiST), `idx_lessons_vehicle_slot` (full GiST), `idx_lessons_learner_id` (B-tree)

### 10. `lesson_notes`
Post-lesson instructor feedback with offline PWA idempotency (`client_id`).

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `lesson_id` | `UUID` | `NOT NULL UNIQUE` FK → `lessons(id)` `ON DELETE CASCADE` |
| `instructor_id` | `UUID` | `NOT NULL` FK → `instructors(id)` `ON DELETE RESTRICT` |
| `learner_id` | `UUID` | `NOT NULL` FK → `learners(id)` `ON DELETE CASCADE` |
| `client_id` | `UUID` | `NOT NULL UNIQUE` (idempotency key for offline PWA sync) |
| `skills_practised` | `JSONB` | `NOT NULL DEFAULT '[]'::jsonb` (JSON array) |
| `rating` | `INT` | Nullable, `CHECK (rating BETWEEN 1 AND 5)` |
| `notes` | `TEXT` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 11. `licence_tracking`
One-to-one learner licence lifecycle tracking. Trigger enforces the 30-day waiting rule.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `learner_id` | `UUID` | `NOT NULL UNIQUE` FK → `learners(id)` `ON DELETE CASCADE` |
| `stage` | `licence_stage` | `NOT NULL DEFAULT 'docs_collected'` |
| `ll_number` | `TEXT` | Nullable |
| `ll_issued_date` | `DATE` | Nullable |
| `earliest_test_date` | `DATE` | Auto-computed: `ll_issued_date + 30 days` |
| `ll_expiry_date` | `DATE` | Auto-computed: `ll_issued_date + 6 months` |
| `test_date` | `DATE` | Nullable; must be `>= earliest_test_date` when `stage = 'test_booked'` |
| `test_vehicle_id` | `UUID` | Nullable FK → `vehicles(id)` `ON DELETE SET NULL` |
| `attempt_count` | `INT` | `NOT NULL DEFAULT 0 CHECK (>= 0)` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` (auto-updated) |

### 12. `payments`
Recorded payments across courses, extra lessons, licence services, and refreshers.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `enrollment_id` | `UUID` | Nullable FK → `enrollments(id)` `ON DELETE SET NULL` |
| `learner_id` | `UUID` | `NOT NULL` FK → `learners(id)` `ON DELETE CASCADE` |
| `amount` | `NUMERIC(10,2)` | `NOT NULL CHECK (> 0)` |
| `category` | `revenue_category` | `NOT NULL` |
| `mode` | `payment_mode` | `NOT NULL` |
| `reference_no` | `TEXT` | Nullable |
| `status` | `TEXT` | `NOT NULL DEFAULT 'paid' CHECK IN ('pending','paid','refunded','failed')` |
| `paid_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` (indexed: `idx_payments_paid_at`) |

### 13. `invoices`
GST invoices (18% GST on `school_fee`; `rto_fee` is GST-exempt pass-through).

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `invoice_number` | `SERIAL` | `NOT NULL UNIQUE` |
| `payment_id` | `UUID` | `NOT NULL UNIQUE` FK → `payments(id)` `ON DELETE CASCADE` |
| `learner_id` | `UUID` | `NOT NULL` FK → `learners(id)` `ON DELETE CASCADE` |
| `school_fee` | `NUMERIC(10,2)` | `NOT NULL CHECK (>= 0)` |
| `gst_amount` | `NUMERIC(10,2)` | `NOT NULL CHECK (>= 0)` |
| `rto_fee` | `NUMERIC(10,2)` | `NOT NULL DEFAULT 0 CHECK (>= 0)` |
| `total_amount` | `NUMERIC(10,2)` | `NOT NULL CHECK (= school_fee + gst_amount + rto_fee)` |
| `pdf_path` | `TEXT` | Nullable |
| `issued_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 14. `vehicle_costs`
Fuel, service, repair, tyre, and miscellaneous fleet expenses.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `vehicle_id` | `UUID` | `NOT NULL` FK → `vehicles(id)` `ON DELETE CASCADE` |
| `cost_type` | `TEXT` | `NOT NULL` |
| `amount` | `NUMERIC(10,2)` | `NOT NULL CHECK (>= 0)` |
| `description` | `TEXT` | Nullable |
| `incurred_on` | `DATE` | `NOT NULL DEFAULT CURRENT_DATE` |

### 15. `vehicle_documents`
Vehicle compliance documents (insurance, PUC, fitness, RC, permit).

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `vehicle_id` | `UUID` | `NOT NULL` FK → `vehicles(id)` `ON DELETE CASCADE` |
| `doc_type` | `TEXT` | `NOT NULL` |
| `doc_number` | `TEXT` | Nullable |
| `expiry_date` | `DATE` | `NOT NULL` |
| `file_path` | `TEXT` | Nullable |

### 16. `fines`
Traffic challans linked back to the responsible lesson via `trace_fine_driver()`.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `vehicle_id` | `UUID` | `NOT NULL` FK → `vehicles(id)` `ON DELETE CASCADE` |
| `fine_time` | `TIMESTAMPTZ` | `NOT NULL` |
| `amount` | `NUMERIC(10,2)` | `NOT NULL CHECK (> 0)` |
| `reason` | `TEXT` | `NOT NULL` |
| `matched_lesson_id` | `UUID` | Nullable FK → `lessons(id)` `ON DELETE SET NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 17. `notifications`
In-app and outbound notifications per user.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | `NOT NULL` FK → `users(id)` `ON DELETE CASCADE` |
| `type` | `TEXT` | `NOT NULL` |
| `message` | `TEXT` | `NOT NULL` |
| `channel` | `TEXT` | `NOT NULL DEFAULT 'in_app'` |
| `read_at` | `TIMESTAMPTZ` | Nullable |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` (indexed: `idx_notifications_user_created`) |

### 18. `test_questions`
Mock learner-licence theory question bank.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `question_text` | `TEXT` | `NOT NULL` |
| `options` | `JSONB` | `NOT NULL` (JSON array) |
| `correct_option_index` | `INT` | `NOT NULL CHECK (>= 0)` |
| `category` | `TEXT` | `NOT NULL` |
| `image_url` | `TEXT` | Nullable |

### 19. `test_attempts`
Learner mock-test score history.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `learner_id` | `UUID` | `NOT NULL` FK → `learners(id)` `ON DELETE CASCADE` |
| `score` | `INT` | `NOT NULL CHECK (0 <= score <= total_questions)` |
| `total_questions` | `INT` | `NOT NULL CHECK (> 0)` |
| `passed_readiness` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` |
| `attempted_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

### 20. `audit_log`
Append-only operational audit trail.

| Column | Type | Constraints / Notes |
| --- | --- | --- |
| `id` | `UUID` | PK |
| `actor_user_id` | `UUID` | Nullable FK → `users(id)` `ON DELETE SET NULL` |
| `action` | `TEXT` | `NOT NULL` |
| `entity_type` | `TEXT` | `NOT NULL` |
| `entity_id` | `UUID` | Nullable |
| `payload` | `JSONB` | `NOT NULL DEFAULT '{}'::jsonb` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` |

---

## Functions & Triggers (`db/functions.sql`)

- **`fn_adjust_enrollment_lessons()` / `trg_lessons_adjust_remaining`**: Decrements `enrollments.lessons_remaining` on non-extra lessons in `scheduled`, `completed`, `late_cancelled`, or `reassigned`, and restores 1 credit on normal `cancelled` (or delete). Rejects booking if `lessons_remaining = 0` (`23514`).
- **`fn_licence_tracking_rules()` / `trg_licence_tracking_dates`**: Computes `earliest_test_date = ll_issued_date + 30 days` and `ll_expiry_date = ll_issued_date + 6 months`. Raises `23514` if `stage = 'test_booked'` with missing `ll_issued_date`, missing `test_date`, or `test_date < earliest_test_date`.
- **`find_free_slots(p_date DATE, p_vehicle_kind vehicle_type, p_woman_instructor BOOLEAN DEFAULT FALSE)`**: Returns available `(instructor_id, vehicle_id, slot)` tuples inside `06:00–20:00` IST matching shifts and free of active lessons.
- **`get_affected_lessons(p_vehicle_id UUID, p_instructor_id UUID, p_from TIMESTAMPTZ, p_to TIMESTAMPTZ)`**: Returns active lessons impacted by a vehicle breakdown or instructor absence.
- **`trace_fine_driver(p_vehicle_id UUID, p_fine_time TIMESTAMPTZ)`**: Matches a traffic fine timestamp to the responsible lesson, instructor, and learner.

## Owner Dashboard Views (`db/views.sql`)

- `v_income_per_course`
- `v_income_per_payment_mode`
- `v_outstanding_dues` (`expected_total = fee_amount + ROUND(fee_amount * 0.18, 2) + rto_fee_amount`)
- `v_cost_per_vehicle`
- `v_conversion_rate`
- `v_first_attempt_pass_rate`

