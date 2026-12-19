# Driving School Management System (DriveFlow)

Full-stack Driving School Management System built with **PostgreSQL 16 (GiST overlap protection)**, **FastAPI**, **React + Vite + TypeScript PWA**, **APScheduler**, **WeasyPrint**, and **k6** load testing.

## Architecture

```mermaid
flowchart LR
    Web["React + Vite PWA (frontend/)"] -->|REST / JSON| API["FastAPI API (backend/, :8000)"]
    API --> DB[("PostgreSQL 16 (db/, :5432)\nbtree_gist + pg_stat_statements")]
    Worker["APScheduler Worker (IST)\n5 daily reminder jobs"] --> DB
    API --> Uploads[("Docker Volume\n/app/uploads")]
    API --> PDF["WeasyPrint\nGST Invoice / Enrollment / Owner PDF"]
    k6["k6 Load Tests (infra/k6/)"] --> API
```

## Repository Structure

- `frontend/` — React + Vite + TypeScript + Tailwind CSS + shadcn/ui PWA frontend (Office, Learner, Parent, Instructor, and Owner portals)
- `backend/` — FastAPI backend service, shared helpers (`notify`, `storage`, `audit`, `pdf`), HTML PDF templates, and standalone APScheduler worker
- `db/` — PostgreSQL schema (`schema.sql`), functions/triggers (`functions.sql`), dashboard views (`views.sql`), seed script (`seed.py`), reset (`reset.sh`), integrity checks (`verify_integrity.sql`), and benchmarks (`benchmark.sql`)
- `infra/` — Docker Compose (`docker-compose.yml`) and `k6` load-testing scripts (`infra/k6/`)
- `docs/` — ER diagram (`er_diagram.mmd`), schema reference (`schema.md`), and 5-minute demo script (`demo_script.md`)
- `Makefile` — Root shortcuts for macOS/Linux

---

## Quick Start (Backend, DB & Worker)

### 1. Copy Environment File

- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```
- **macOS / Linux:**
  ```bash
  cp .env.example .env
  ```

### 2. Boot Docker Stack

Make sure **Docker Desktop** is running:

```powershell
docker compose --env-file .env -f infra/docker-compose.yml up --build -d
```

*(macOS/Linux shortcut: `make up`)*

### 3. Initialize & Seed Database

- **Git Bash / macOS / Linux:** `bash db/reset.sh` (or `make reset`)
- **Windows PowerShell (no host Python deps needed):**
  ```powershell
  docker exec -i driving_school_db sh -c "psql -U admin -d driving_school -v ON_ERROR_STOP=1 -f /db/init/00_extensions.sql -f /db/schema.sql -f /db/functions.sql -f /db/views.sql"
  docker exec driving_school_api python /db/seed.py
  ```

### 4. Verify Health & Worker

- **Web App (Docker):** `http://localhost:3000` (proxies `/api/` and `/health` to FastAPI)
- **API Health:** `http://localhost:8000/health` (checks Postgres + `Asia/Kolkata` timezone)
- **Trigger all 5 reminder jobs on demand:**
  ```powershell
  docker exec driving_school_worker python -m app.worker --run-once
  ```
- **Verify database integrity (all 7 checks):**
  ```powershell
  docker exec driving_school_db psql -U admin -d driving_school -v ON_ERROR_STOP=1 -f /db/verify_integrity.sql
  ```

---

## Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

Optional environment configuration: copy `frontend/.env.example` to `frontend/.env` to point `VITE_API_BASE_URL` at the FastAPI backend and toggle `VITE_USE_MOCK_API=false`.

### Frontend Verification Commands

```bash
cd frontend
npx tsc -b
npm run lint
npm run build
```

---

## Demo Logins (Password: `demo123`)

| Email | Role | Portal |
| :--- | :--- | :--- |
| `owner@school.local` | `owner` | Owner dashboard & analytics |
| `office@school.local` | `office` | Front-desk CRM, billing, scheduling |
| `instructor1@school.local` | `instructor` | Vikram Sharma (morning shift) |
| `learner1@school.local` | `learner` | Aarav Patel |
| `parent1@school.local` | `parent` | Parent of Aarav Patel |

---

## Background Reminder Worker (IST)

Runs in a **separate `worker` container** (so multi-worker FastAPI never sends duplicate alerts). Every job enforces same-day IST idempotency.

| Job | Schedule (IST) | Channel |
| :--- | :--- | :--- |
| Vehicle doc expiry (15-day window) | Daily `08:00` | `in_app` (`owner`, `office`) |
| LL 30-day test eligible | Daily `08:30` | `whatsapp` (`learner`) + `in_app` (`office`) |
| LL 6-month expiry warning (30-day window) | Daily `08:35` | `whatsapp` (`learner`) + `in_app` (`office`) |
| Overdue payment reminders | Daily `10:00` | `whatsapp` (`learner`) + `in_app` (`office` summary) |
| Day-before lesson reminders | Daily `18:00` | `whatsapp` (`learner` & `parent`) |

---

## Shared Backend Helpers (`backend/app/services/`)

- `notifications.py` → `notify(db, user_id, notif_type, message, channel="whatsapp", commit=True)`
- `storage.py` → `save_upload(file, category)` & `save_signature_base64(data_url, learner_id)`
- `audit.py` → `log_audit(db, actor_user_id, action, entity_type, entity_id=None, payload=None, commit=False)`
- `pdf.py` → `render_invoice_pdf(invoice_data)`, `render_enrollment_pdf(learner_data, signature_path=None)`, `render_dashboard_pdf(summary_data)`, `save_pdf_bytes(...)`

---

## Load Testing (`infra/k6/`)

```powershell
# 1. 7 AM Rush (500 VUs racing for 1 slot — expect 1x 201, 499x 409, 0x 5xx)
k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=<jwt> -e LEARNER_ID=<uuid> -e INSTRUCTOR_ID=<uuid> -e VEHICLE_ID=<uuid> infra/k6/rush.js

# 2. Mixed Workload (free slots, learner profile, owner dashboard)
k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=<jwt> -e LEARNER_ID=<uuid> infra/k6/mixed.js

# 3. Breakdown Storm (vehicle breakdown while concurrent users read/book)
k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=<jwt> -e VEHICLE_ID=<uuid> infra/k6/breakdown.js

# 4. 5-Minute Soak (steady traffic checking latency & leak stability)
k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=<jwt> infra/k6/soak.js
```

After each run, verify zero overlaps and inspect top slow queries:

```powershell
docker exec driving_school_db psql -U admin -d driving_school -f /db/verify_integrity.sql
docker exec driving_school_db psql -U admin -d driving_school -c "SELECT calls, round(mean_exec_time::numeric,2) AS mean_ms, left(query,100) FROM pg_stat_statements ORDER BY mean_exec_time DESC LIMIT 10;"
```
