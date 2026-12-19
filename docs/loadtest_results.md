# Database Baseline Benchmark & Load Test Results

> **Captured:** `2026-12-19` (IST) against Dockerized **PostgreSQL 16** (`driving_school_db`) with deterministic seed data (`125` learners, `10` instructors, `18` vehicles, `363` lessons, `30` leads, `40` test questions).
>
> **Environment Settings:** `max_connections = 200` | `timezone = Asia/Kolkata` | `shared_preload_libraries = pg_stat_statements` | `active_connections = 2` (idle).

---

## 1. Database Query Baseline (`db/benchmark.sql`)

| # | Query / View | Rows | Planning (ms) | Execution (ms) | Notes / Buffers |
| :-: | :--- | ---: | ---: | ---: | :--- |
| 1 | `find_free_slots(tomorrow, 'car', FALSE)` | 877 | 1.104 | **64.561** | Cold read (`shared hit=1342, read=4`); **slowest DB call** |
| 2 | `find_free_slots(tomorrow, 'scooter', TRUE)` | 307 | 0.030 | **2.856** | Warm cache (`shared hit=64`) |
| 3 | `trace_fine_driver(vehicle_id, fine_time)` | 1 | 9.427 | **3.143** | Uses GiST index `idx_lessons_vehicle_slot` |
| 4 | `v_income_per_course` | 4 | 9.082 | **3.039** | All paid course receipts |
| 5 | `v_income_per_payment_mode` | 3 | 0.530 | **0.130** | UPI / Card / Cash split |
| 6 | `v_outstanding_dues` | 15 | 1.229 | **0.787** | Active unpaid balances |
| 7 | `v_cost_per_vehicle` | 18 | 1.671 | **0.825** | Fuel, service, fines, breakdowns |
| 8 | `v_conversion_rate` | 1 | 0.866 | **0.273** | Enquiry → converted ratio |
| 9 | `v_first_attempt_pass_rate` | 1 | 0.479 | **0.555** | 1st-attempt RTO pass ratio |

**Combined time for all 6 owner dashboard views:** `~5.61 ms` execution time (ideal to cache for 30–60s in FastAPI under heavy load).

---

## 2. Database Integrity Baseline (`db/verify_integrity.sql`)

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

## 3. Early Tuning Notes for P1 & P2

1. **`find_free_slots` (64.56 ms cold / 877 rows):** When called by 250–350 concurrent VUs in `mixed.js`, returning every `(instructor × vehicle × slot)` pair will dominate DB CPU. Consider:
   - Adding a short TTL cache (15–30s) or aggregating by time window (`slot` + available counts) before returning 800+ raw combinations.
   - Re-running `db/benchmark.sql` warm (after `SELECT pg_stat_statements_reset();`) to separate cold-buffer reads from steady-state cost.
2. **Owner Dashboard Views (5.61 ms total):** Add a 30–60s in-memory (or Redis) cache on `GET /api/v1/owner/analytics`.
3. **`trace_fine_driver` (3.14 ms):** Already correctly uses GiST index `idx_lessons_vehicle_slot` — no index change needed.
4. **Reset `pg_stat_statements` before `k6` runs** so DDL (`CREATE TABLE`) statements don't pollute the top-10 table:
   ```sql
   SELECT pg_stat_statements_reset();
   ```

---

## 4. `k6` Load Test Results *(Pending P2 `/api/v1` Routes Merge)*

| Script | Scenario | Target | Before (Baseline) | After (Tuned) | Status |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `infra/k6/rush.js` | 500 VUs racing 1 slot (7 AM) | `1× 201`, `499× 409`, `0× 5xx` | *Pending* | *Pending* | ⏳ |
| `infra/k6/mixed.js` | 100→350 VUs mixed workload | `p95 < 500 ms`, `p99 < 1200 ms` | *Pending* | *Pending* | ⏳ |
| `infra/k6/breakdown.js` | 50 VUs + breakdown storm | `0× 5xx`, 0 overlaps | *Pending* | *Pending* | ⏳ |
| `infra/k6/soak.js` | 50 VUs × 5 minutes | Flat latency, no leaks | *Pending* | *Pending* | ⏳ |

### Re-Run Commands After P2 Merges

```powershell
docker exec driving_school_db psql -U admin -d driving_school -c "SELECT pg_stat_statements_reset();"
k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=<jwt> -e LEARNER_ID=<uuid> -e INSTRUCTOR_ID=<uuid> -e VEHICLE_ID=<uuid> infra/k6/rush.js
k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=<jwt> -e LEARNER_ID=<uuid> infra/k6/mixed.js
docker exec driving_school_db psql -U admin -d driving_school -f /db/verify_integrity.sql
docker exec driving_school_db psql -U admin -d driving_school -c "SELECT calls, round(mean_exec_time::numeric,2) AS mean_ms, round(total_exec_time::numeric,2) AS total_ms, left(query,120) FROM pg_stat_statements ORDER BY mean_exec_time DESC LIMIT 10;"
```
