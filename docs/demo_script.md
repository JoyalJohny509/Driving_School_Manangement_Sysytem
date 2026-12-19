# 5-Minute Demo Script — DriveFlow Driving School

## Pre-Demo Reset Checklist (Run 5 Minutes Before Presenting)

1. Reset and re-seed a clean database:
   ```powershell
   docker exec -i driving_school_db sh -c "psql -U admin -d driving_school -v ON_ERROR_STOP=1 -f /db/init/00_extensions.sql -f /db/schema.sql -f /db/functions.sql -f /db/views.sql"
   docker exec driving_school_api python /db/seed.py
   ```
2. Verify `/health` returns `status: ok`, `db: ok`, `db_timezone: Asia/Kolkata`:
   ```powershell
   Invoke-RestMethod http://localhost:8000/health
   ```
3. Verify DB integrity baseline (**7/7 PASS**):
   ```powershell
   docker exec driving_school_db psql -U admin -d driving_school -v ON_ERROR_STOP=1 -f /db/verify_integrity.sql
   ```
4. Pre-open browser tabs:
   - `http://localhost:5173/office` (Office CRM)
   - `http://localhost:5173/learner` (Learner & Practice Tests)
   - `http://localhost:5173/instructor` (Instructor Today Schedule)
   - `http://localhost:5173/owner` (Owner Analytics)
   - `http://localhost:8000/docs` (FastAPI Swagger)

**Demo password for all accounts:** `demo123` (`owner@school.local`, `office@school.local`, `instructor1@school.local`, `learner1@school.local`, `parent1@school.local`).

---

## Live Demo Flow (5 Minutes)

### 0:00–1:15 — Learner Onboarding & Licence Tracker (P2 / P3)
- Start on `/office/leads`: show capturing an enquiry (phone, vehicle preference, pickup address, has-LL).
- Convert lead → learner → enrollment with **zero re-entry** (`/office/enrollments`), showing document checklist and phone canvas e-signature.
- Open `/office/licences`: highlight the **30-day LL waiting rule** (auto-computed earliest test date = `LL + 30 days`, expiry = `LL + 6 months`).

### 1:15–2:30 — Scheduling, Instructor & Learner Experience (P3)
- Open `/office/schedule`: book a lesson and toggle **Car (45 min)** vs **Scooter (30 min)**; show conflict detection.
- Switch to `/instructor`: today's pickup schedule & quick post-lesson note form.
- Switch to `/learner` → `/learner/practice-tests`: start a timed RTO theory test showing live countdown and readiness tracking (80%+).

### 2:30–3:45 — Billing, GST Invoices, Owner Analytics & Reminders (P3 / P4)
- Open `/office/payments`: record a payment and show the **GST Invoice** breakdown (18% GST = 9% CGST + 9% SGST on school fee, **RTO pass-through at 0% GST**).
- Switch to `/owner`: showcase revenue, fleet cost, conversion rate, and first-attempt pass rate charts + CSV export.
- Run the standalone reminder worker live (proves scheduled IST alerts + **idempotency**):
  ```powershell
  docker exec driving_school_worker python -m app.worker --run-once
  docker exec driving_school_worker python -m app.worker --run-once
  ```
  Highlight: Run 1 creates `[MOCK WHATSAPP]` & `[MOCK IN_APP]` alerts; Run 2 sends **0 duplicates**.

### 3:45–5:00 — Database Correctness & Load-Test Closer (P1 / P4)
- Show PostgreSQL `btree_gist` exclusion constraints (`no_instructor_overlap`, `no_vehicle_overlap`).
- Run (or show saved screenshots of) `infra/k6/rush.js` (**500 VUs racing for 1 slot at 7 AM**):
  - **Exactly 1** returns `201 Created`
  - **499** return `409 Conflict` (`SLOT_TAKEN`)
  - **0** `500` server errors
- Close by running `db/verify_integrity.sql` proving **0 overlaps, 0 out-of-hours lessons, 0 negative credits** across all 7 checks.

---

## Backup Plan (If Live Network / Demo Hits a Snag)
- Have terminal screenshots of `rush.js`, `mixed.js`, `verify_integrity.sql`, and sample rendered PDFs (`INV-00001`, enrollment form, owner report) ready to display.
