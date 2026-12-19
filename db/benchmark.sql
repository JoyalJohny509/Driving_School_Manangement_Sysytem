-- Driving School Management System — Query Performance Benchmarks
-- Usage:
--   docker exec -i driving_school_db psql -U admin -d driving_school -v ON_ERROR_STOP=1 < db/benchmark.sql
--
-- Note: find_free_slots() is a PL/pgSQL function, so EXPLAIN shows a Function Scan
-- wrapper with total execution time and buffer usage. Use the expanded SQL query
-- or auto_explain if you need to inspect its internal join/index plan.

\echo '=== 1. find_free_slots (car, any instructor) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM find_free_slots(CURRENT_DATE + 1, 'car', FALSE);

\echo '=== 2. find_free_slots (scooter, woman instructor) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM find_free_slots(CURRENT_DATE + 1, 'scooter', TRUE);

\echo '=== 3. trace_fine_driver (real seeded completed lesson) ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.*
FROM (
    SELECT vehicle_id, lower(slot) + INTERVAL '12 minutes' AS fine_time
    FROM lessons
    WHERE status = 'completed'
    ORDER BY created_at DESC
    LIMIT 1
) sample
CROSS JOIN LATERAL trace_fine_driver(sample.vehicle_id, sample.fine_time) t;

\echo '=== 4. v_income_per_course ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM v_income_per_course;

\echo '=== 5. v_income_per_payment_mode ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM v_income_per_payment_mode;

\echo '=== 6. v_outstanding_dues ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM v_outstanding_dues;

\echo '=== 7. v_cost_per_vehicle ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM v_cost_per_vehicle;

\echo '=== 8. v_conversion_rate ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM v_conversion_rate;

\echo '=== 9. v_first_attempt_pass_rate ==='
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM v_first_attempt_pass_rate;

-- ============================================================================
-- Top 10 slowest queries from pg_stat_statements (uncomment during k6 testing)
-- ============================================================================
-- SELECT
--     calls,
--     ROUND(mean_exec_time::numeric, 2) AS mean_ms,
--     ROUND(max_exec_time::numeric, 2)  AS max_ms,
--     ROUND(total_exec_time::numeric, 2) AS total_ms,
--     rows,
--     shared_blks_hit,
--     shared_blks_read,
--     LEFT(query, 160) AS query_snippet
-- FROM pg_stat_statements
-- ORDER BY mean_exec_time DESC
-- LIMIT 10;

