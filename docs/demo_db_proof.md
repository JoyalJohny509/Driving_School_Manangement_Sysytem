# Demo Database Proof Sheet (`docs/demo_db_proof.md`)

> Pre-demo reset, integrity verification, and 1-minute live PostgreSQL proof queries using real seeded UUIDs.

## 1. Pre-Demo Reset & Integrity Check (Windows PowerShell)

Run the reset script via **Git Bash** (or WSL) from the repo root right before presenting:

```bash
"C:\Program Files\Git\bin\bash.exe" ./db/reset.sh
```

Then run the 7-check integrity audit inside `driving_school_db`:

```powershell
Get-Content db/verify_integrity.sql | docker exec -i driving_school_db psql -U admin -d driving_school
```

Expected output: all **7/7** checks return `0 | PASS` (`instructor_overlaps`, `vehicle_overlaps`, `out_of_hours_lessons`, `invalid_durations`, `early_test_bookings`, `negative_lessons_remaining`, `duplicate_offline_notes`).

## 2. k6 Load-Test & Post-Load Integrity Commands

Scripts live in `infra/k6/`:
- `infra/k6/rush.js`
- `infra/k6/breakdown.js`
- `infra/k6/mixed.js`
- `infra/k6/soak.js`

```powershell
k6 run infra/k6/rush.js
Get-Content db/verify_integrity.sql | docker exec -i driving_school_db psql -U admin -d driving_school
```

## 3. 1-Minute Live Closer Queries (All Safe: `BEGIN; ... ROLLBACK;`)

Open a `psql` session:

```powershell
docker exec -it driving_school_db psql -U admin -d driving_school
```

### A. Breakdown Reassignment Preview (`get_affected_lessons`)

```sql
BEGIN;
SELECT * FROM get_affected_lessons('a953c4f1-3d4f-425f-adb7-93e9a18a3454', NOW());

-- Preview atomic reassignment to an available scooter
UPDATE lessons
SET status = 'reassigned'
WHERE id = '5c94611e-f053-4a9e-baa4-1855f5412f1e';
ROLLBACK;
```

### B. Live Double-Booking Proof (PostgreSQL `23P01` Exclusion Violation)

```sql
BEGIN;
-- Intentionally overlaps existing scheduled lesson 2226dd78-427f-41a7-90ac-9c28e1bebac5
-- Instructor: 34eebd5f-1f6e-46ce-8408-0e2982f07a8c | 2026-12-29 17:00–17:30 IST
INSERT INTO lessons (
  learner_id, instructor_id, vehicle_id, vehicle_kind, slot, status, home_pickup, is_extra_lesson
) VALUES (
  '7173ecbf-f64d-4c6b-a190-021ca8929ec7',
  '34eebd5f-1f6e-46ce-8408-0e2982f07a8c',
  '2bbe73bb-d257-4440-934f-025a0ca14dcb',
  'scooter',
  tstzrange('2026-12-29 17:00:00+05:30', '2026-12-29 17:30:00+05:30', '[)'),
  'scheduled',
  false,
  true
);
-- Expected: ERROR: conflicting key value violates exclusion constraint "no_instructor_overlap" (SQLSTATE 23P01)
ROLLBACK;
```

### C. Traffic Fine Driver Trace (`trace_fine_driver`)

```sql
SELECT *
FROM trace_fine_driver(
  'a953c4f1-3d4f-425f-adb7-93e9a18a3454',
  '2026-12-29 16:42:00+05:30'::timestamptz
);
```

## 4. Connection Pool & `max_connections` Summary

- PostgreSQL `max_connections`: **200** (`infra/docker-compose.yml` `-c max_connections=200`).
- Live `pg_stat_activity` baseline (`driving_school`): **1 active, 3 idle** (4 total).
- FastAPI SQLAlchemy async engine (`backend/app/core/database.py` + `config.py`):
  - `db_pool_size`: **20**
  - `db_max_overflow`: **10** (max **30** connections per API worker process)
  - `pool_pre_ping`: **true**
- **Recommendation for Person 2 & 4:** Keep `worker` + `api` total max connections comfortably under `max_connections - 20` (for 1 API worker + 1 APScheduler worker = ~40–60 max connections, plenty of headroom under `200`). For k6 spikes with multiple Uvicorn workers (`--workers N`), set `db_pool_size=10`, `db_max_overflow=10` per worker so `N * 20 <= 160`.

## 5. Proposed Index Tweaks (Awaiting Approval — `db/` Untouched)

All 6 owner dashboard views currently finish in **0.17 ms – 12.6 ms** on the seeded dataset, and `trace_fine_driver` already hits the GiST index `idx_lessons_vehicle_slot`. Suggested optional indexes for larger production scale (>10k rows):

```sql
-- Speed up learner/parent dashboard lookups (currently Seq Scan on 125 rows)
CREATE INDEX IF NOT EXISTS idx_learners_user_id ON learners(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_learners_parent_user_id ON learners(parent_user_id) WHERE parent_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_enrollments_learner_status ON enrollments(learner_id, status);
```

