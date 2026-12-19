# API Contract & Layer Alignment Guide (`/api/v1`)

> **Single source of truth** reconciling:
> - **Database (P1):** `db/schema.sql`, `db/functions.sql`, `db/views.sql`, `docs/schema.md`
> - **Backend (P2):** `origin/feat/skeleton` (`auth.py`, `stubs.py`)
> - **Frontend (P3):** `frontend/src/features/*/api/*.ts`, `use-offline-sync.ts`
> - **Load Tests (P4):** `infra/k6/*.js`
> - **Nginx Proxy (P4):** `frontend/nginx.conf` (proxies `/api/` → `http://api:8000`)

---

## 1. Critical Mismatches Caught (Fix Before Integration!)

| # | Layer | Current Bug / Drift | Required Fix |
| :-: | :--- | :--- | :--- |
| 1 | **P2 `auth.py`** | Queries `SELECT id, name, ... FROM users` | P1's column is **`full_name`**, not `name`. Change SQL and JWT payload to `full_name` (and accept `UUID`, not `int`). |
| 2 | **P2 `stubs.py`** | Uses integer IDs (`1`, `101`, `501`) and `"status": "booked"` | All PKs in `db/schema.sql` are **`UUID`**. Valid `lesson_status` enum values are: `'scheduled'`, `'completed'`, `'cancelled'`, `'late_cancelled'`, `'reassigned'`. |
| 3 | **P2 Routes** | Missing `/api/v1` prefix and role prefixes (`/leads`, `/slots`, `/dashboard`) | Mount all FastAPI routers under **`/api/v1`** so both `frontend/` (`VITE_API_BASE_URL=/api/v1`) and `nginx.conf` (`location /api/`) work without rewriting URLs. |
| 4 | **Error Format** | Standardize conflict & rule errors across all routes | Always return `{ "error": "CODE", "message": "..." }` matching [docs/schema.md](schema.md#error-code-mapping-backend-api-contract) (`23P01` → `409 SLOT_TAKEN`, `23514` → `422` / `409 NO_LESSONS_REMAINING`). |
| 5 | **DB Course Prices** | Seeded prices differ from FirstGear brief | Confirm with P1 whether to update `db/seed.py` to: Two-Wheeler `₹3,500` (10×30m), Car Learner `₹7,500` (20×45m), Car + Licence `₹10,500` (20×45m), Refresher `₹700/lesson`. |

---

## 2. Canonical Endpoint Map (Base: `/api/v1`)

### Auth & Platform Health
| Method | Path | Source | Notes |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` *(root)* | P4 `main.py` | DB connectivity + `Asia/Kolkata` timezone check (also proxied by Nginx at `/health`). |
| `POST` | `/api/v1/auth/login` | P2 `auth.py` | Fix `users.name` → `users.full_name`; returns JWT + user object (`id` UUID, `full_name`, `email`, `role`). |
| `GET` | `/api/v1/auth/me` | P2 `auth.py` | Current authenticated user from JWT. |

### Office CRM, Learners, Enrollments & Licences
| Method | Path | Frontend Caller | DB Table / Function |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/office/dashboard` | `officeApi.ts` | Aggregated office KPIs |
| `GET` / `POST` | `/api/v1/office/enquiries` | `officeApi.ts` | `leads` (`lead_stage`: `new`, `trial_booked`, `converted`, `lost`) |
| `PATCH` | `/api/v1/office/enquiries/{enquiry_id}` | `officeApi.ts` | Update stage / follow-up / notes |
| `GET` / `POST` | `/api/v1/office/learners` | `officeApi.ts` | `learners` (search by `q` name/phone) |
| `GET` | `/api/v1/office/learners/{learner_id}` | `officeApi.ts`, `mixed.js` | Learner profile + history timeline + lessons |
| `GET` / `POST` | `/api/v1/office/enrollments` | `officeApi.ts` | `enrollments` + `save_upload` + `save_signature_base64` + `render_enrollment_pdf` |
| `PATCH` | `/api/v1/office/enrollments/{enrollment_id}` | `officeApi.ts` | Update enrollment status / docs / signature |
| `GET` | `/api/v1/office/licences` | `officeApi.ts` | `licence_tracking` |
| `PATCH` | `/api/v1/office/licences/{licence_id}` | `officeApi.ts` | Triggers 30-day rule (`23514` → `422 LL_WAITING_RULE_VIOLATION`) |
| `POST` | `/api/v1/office/licences/{licence_id}/rto-tests` | `officeApi.ts` | Book test / assign practice car |
| `PATCH` | `/api/v1/office/licences/{licence_id}/rto-tests/{test_id}` | `officeApi.ts` | Pass → review prompt; Fail → extra lessons |

### Scheduling, Fleet, Breakdown & Fines
| Method | Path | Frontend / k6 Caller | DB Table / Function |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/office/lessons/free-slots` | `mixed.js`, `breakdown.js` *(new for UI)* | Calls `find_free_slots(p_date, p_vehicle_kind, p_woman_instructor)` |
| `GET` / `POST` | `/api/v1/office/lessons` | `schedulingApi.ts`, `rush.js` | `lessons` (`23P01` → **`409 SLOT_TAKEN`**) |
| `PUT` / `PATCH` | `/api/v1/office/lessons/{lesson_id}` | `schedulingApi.ts` | Reschedule / cancel (`<3h` → `late_cancelled`) |
| `GET` / `POST` / `PUT` / `PATCH` | `/api/v1/office/instructors[/{id}]` | `schedulingApi.ts` | `instructors` (`is_available`, shifts, `gender`, `hourly_rate`) |
| `GET` / `PATCH` | `/api/v1/office/vehicles[/{id}]` | `schedulingApi.ts` | `vehicles`, `vehicle_costs`, `vehicle_documents` |
| `POST` | `/api/v1/office/vehicles/{vehicle_id}/breakdown` | `breakdown.js` | Calls `get_affected_lessons(...)` + reassigns + calls `notify()` |
| `POST` | `/api/v1/office/fines` *(recommended)* | Fine tracing UI | Calls `trace_fine_driver(vehicle_id, fine_time)` |

### Instructor, Learner & Parent Portals
| Method | Path | Frontend Caller | DB Table |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/instructor/lessons/{lesson_id}/notes` | `use-offline-sync.ts` | `lesson_notes` (idempotent on `client_id` UUID!) |
| `GET` | `/api/v1/learner/dashboard` | `learnerApi.ts` | Learner schedule, countdown, progress |
| `GET` | `/api/v1/learner/practice-tests/questions` | `learnerApi.ts` | `test_questions` (40 seeded) |
| `GET` | `/api/v1/learner/practice-tests/attempts` | `learnerApi.ts` | `test_attempts` |
| `POST` | `/api/v1/learner/practice-tests/submit` | `learnerApi.ts` | Server-side scoring + `passed_readiness` (≥80%) |
| `PATCH` | `/api/v1/learner/profile` | `learnerApi.ts` | `learners` |

### Payments, Invoices, Owner Analytics & Notifications
| Method | Path | Frontend / k6 Caller | DB Table / Helper |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/api/v1/office/payments` | `paymentsApi.ts` | `payments` + auto-creates `invoices` (18% GST + 0% RTO pass-through) |
| `GET` | `/api/v1/office/payments/summaries` | `paymentsApi.ts` | `v_outstanding_dues` |
| `GET` | `/api/v1/office/invoices/{invoice_id}/pdf` | Download button | `render_invoice_pdf()` (`application/pdf`) |
| `GET` | `/api/v1/owner/analytics` | `ownerApi.ts`, `mixed.js`, `soak.js` | All 6 `v_*` dashboard views (cached 30–60s) |
| `GET` | `/api/v1/owner/analytics/pdf` | Export button | `render_dashboard_pdf()` (`application/pdf`) |
| `GET` | `/api/v1/notifications` | In-app bell/feed | `notifications` (`read_at IS NULL` = unread) |

---

## 3. Shared Platform Helpers Ready to Import (P4)

P2 routers should import these directly from `backend/app/services/`:

- `notify(db, user_id, notif_type, message, channel="whatsapp", commit=True)`
- `save_upload(file, category) -> str`
- `save_signature_base64(data_url, learner_id) -> str`
- `log_audit(db, actor_user_id, action, entity_type, entity_id=None, payload=None, commit=False)`
- `render_invoice_pdf(invoice_data) -> bytes`
- `render_enrollment_pdf(learner_data, signature_path=None) -> bytes`
- `render_dashboard_pdf(summary_data) -> bytes`
