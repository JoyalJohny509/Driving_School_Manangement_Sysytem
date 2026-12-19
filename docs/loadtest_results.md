# Database Baseline & Live `k6` Load Test Results

> **Captured:** `2026-12-19` (IST) against the full live stack (`driving_school_db` Postgres 16 + `driving_school_api` FastAPI + `driving_school_worker` + `driving_school_web` Nginx).
>
> **Seed Data:** `125` learners, `10` instructors, `18` vehicles, `363` lessons, `30` leads, `40` test questions.
> **Postgres Settings:** `max_connections = 200` | `timezone = Asia/Kolkata` | `pg_stat_statements` enabled.

---

## 1. Live `k6` Before vs. After Results

### A. 7 AM Rush — `infra/k6/rush.js` (100 VUs racing for the EXACT same slot)

| Metric | Before (4 workers, dual GiST deadlock) | After (sorted `pg_advisory_xact_lock` + `40P01` guard) | Result |
| :--- | :---: | :---: | :--- |
| `status_201_created` | `1` (`119.73 ms`) | **`1`** (`442.73 ms`) | **Exactly 1 winner** |
| `status_409_conflict` | `58` | **`99`** | **100% clean conflicts** |
| `status_5xx_error` | `41` (`SQLSTATE 40P01` deadlock) | **`0`** | **100% eliminated** |
| `p95` latency | `28.47 s` | **`2.04 s`** | **14.0× faster** |
| Checks passed | `59.00%` | **`100.00%`** (200/200) | **ALL THRESHOLDS PASS** |
| DB rows booked at 7 AM | `1` | **`1`** | **Zero double-bookings** |

### B. 7 AM Rush — `infra/k6/rush.js` (500 VUs via Nginx `http://localhost:3000`)

| Metric | Before (1 worker `--reload`) | Before (4 workers, no lock) | After (4 workers + advisory lock) |
| :--- | :---: | :---: | :---: |
| `status_201_created` | `1` | `0` | **`1`** (`121.54 ms`) |
| `status_409_conflict` | `217` | `0` | **`215`** |
| `status_5xx_error` | `0` | `71` (deadlock) | **`0`** |
| `status_other` | `282` (`connectex`*) | `429` | `284` (`connectex`*) |
| `p95` latency | `1.72 s` | `53.44 s` | **`2.62 s`** |
| DB rows booked at 7 AM | `1` | `1` | **`1`** |

*\*Note: `connectex` failures at instant 500-socket bursts come from the Windows host loopback SYN queue (Docker Desktop port forwarding), not FastAPI or Postgres — zero `5xx` errors and exactly 1 row inserted in Postgres every run.*

### C. Mixed Workload — `infra/k6/mixed.js` (150 VUs: 50% slots, 30% learners, 20% dashboard)

| Metric | Before (1 worker `--reload`) | After (`--workers 4 --backlog 2048`) | Improvement |
| :--- | :---: | :---: | :---: |
| `avg` latency | `138.47 ms` | **`12.90 ms`** | **10.7× faster** |
| `p95` latency | `498.88 ms` | **`37.36 ms`** | **13.4× faster** |
| `max` latency | `3.56 s` | **`357.99 ms`** | **10.0× faster** |
| Throughput | `171.4 req/s` (6,907 reqs) | **`239.6 req/s`** (9,631 reqs) | **+40% throughput** |
| Error rate | `0.00%` | **`0.00%`** | **100% checks passed (19,262/19,262)** |

### D. Breakdown Storm & Soak Tests

| Test | Scenario | Requests | Throughput | Error Rate | `avg` | `p95` | Checks |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :---: |
| `infra/k6/breakdown.js` | 50 VUs + vehicle breakdown trigger | 3,688 | `182.0 req/s` | `0.00%` | `22.37 ms` | **`67.48 ms`** | **100% (7,376/7,376)** |
| `infra/k6/soak.js` | 30 VUs steady (`/api/v1/health` + `/dashboard`) | 4,678 | `93.1 req/s` | `0.00%` | `8.59 ms` | **`18.04 ms`** | **100% (4,678/4,678)** |

---

## 2. Database Integrity Proof After All Load Tests (`db/verify_integrity.sql`)

| Check | Violations | Status |
| :--- | ---: | :---: |
| `instructor_overlaps` | 0 | **PASS** |
| `vehicle_overlaps` | 0 | **PASS** |
| `out_of_hours_lessons` | 0 | **PASS** |
| `invalid_durations` | 0 | **PASS** |
| `early_test_bookings` | 0 | **PASS** |
| `negative_lessons_remaining` | 0 | **PASS** |
| `duplicate_offline_notes` | 0 | **PASS** |

---

## 3. Root-Cause Fixes Applied During Load Testing

1. **PostgreSQL Dual-GiST Deadlock (`SQLSTATE 40P01`) in `backend/app/routers/scheduling.py`:**
   - Under 4 concurrent workers inserting the same `(instructor_id, vehicle_id, slot)`, Postgres detected deadlocks between `no_instructor_overlap` and `no_vehicle_overlap`, returning `41 × 500` errors at `28.47 s` p95.
   - **Fix:** Acquired deterministic **sorted** transaction advisory locks (`pg_advisory_xact_lock(hashtext('instructor:...'))` and `'vehicle:...'`) before `INSERT`, plus explicit `OperationalError` deadlock fallback → `409 SLOT_TAKEN`. GiST exclusion constraints remain intact as the storage-level guarantee.
2. **Multi-Worker Uvicorn Tuning (`infra/docker-compose.yml`):**
   - Switched `api` from single-process `--reload` to `--workers ${API_WORKERS:-4} --backlog 2048` → **`13.4×` lower `p95`** on `mixed.js` (`498.88 ms → 37.36 ms`).
3. **Integration Regressions Caught After P2 Merge:**
   - Restored `weasyprint`, `jinja2`, `apscheduler`, `tzdata`, `psycopg2-binary`, `bcrypt`, `alembic`, and `faker` in `backend/requirements.txt` (dropped during PR #18).
   - Updated `frontend/nginx.conf` `/health` proxy target to `/api/v1/health` (matching P2's route prefix).

---

## 4. Database Query Baseline (`db/benchmark.sql` + `pg_stat_statements`)

| # | Query / View | Rows | Execution (ms) |
| :-: | :--- | ---: | ---: |
| 1 | `find_free_slots(tomorrow, 'car', FALSE)` | 877 | **64.561** (cold) |
| 2 | `find_free_slots(tomorrow, 'scooter', TRUE)` | 307 | **2.856** |
| 3 | `trace_fine_driver(vehicle_id, fine_time)` | 1 | **3.143** (GiST index) |
| 4 | `v_income_per_course` | 4 | **3.039** |
| 5 | `v_income_per_payment_mode` | 3 | **0.130** |
| 6 | `v_outstanding_dues` | 15 | **0.787** |
| 7 | `v_cost_per_vehicle` | 18 | **0.825** |
| 8 | `v_conversion_rate` | 1 | **0.273** |
| 9 | `v_first_attempt_pass_rate` | 1 | **0.555** |

Live `pg_stat_statements` averages during `mixed.js` + `soak.js` (9,600+ requests): **dashboard KPI queries `0.06–0.10 ms`**, **slot lookup `0.07 ms`**, **learner query `0.09 ms`**.
