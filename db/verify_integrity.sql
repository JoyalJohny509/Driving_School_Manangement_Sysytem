-- Driving School Management System — Read-Only Database Integrity Verification
-- Usage:
--   docker exec -i driving_school_db psql -U admin -d driving_school -v ON_ERROR_STOP=1 < db/verify_integrity.sql
--
-- Every check must report violation_count = 0 (status = 'PASS').

WITH checks (check_order, check_name, violation_count) AS (
    -- Check 1: Overlapping active lessons for the same instructor
    SELECT
        1,
        'instructor_overlaps',
        COUNT(*)::bigint
    FROM lessons a
    JOIN lessons b
      ON a.id < b.id
     AND a.instructor_id = b.instructor_id
     AND a.slot && b.slot
    WHERE a.status IN ('scheduled', 'reassigned')
      AND b.status IN ('scheduled', 'reassigned')

    UNION ALL

    -- Check 2: Overlapping active lessons for the same vehicle
    SELECT
        2,
        'vehicle_overlaps',
        COUNT(*)::bigint
    FROM lessons a
    JOIN lessons b
      ON a.id < b.id
     AND a.vehicle_id = b.vehicle_id
     AND a.slot && b.slot
    WHERE a.status IN ('scheduled', 'reassigned')
      AND b.status IN ('scheduled', 'reassigned')

    UNION ALL

    -- Check 3: Lessons outside 06:00-20:00 IST or crossing midnight IST
    SELECT
        3,
        'out_of_hours_lessons',
        COUNT(*)::bigint
    FROM lessons
    WHERE (lower(slot) AT TIME ZONE 'Asia/Kolkata')::date
          <> (upper(slot) AT TIME ZONE 'Asia/Kolkata')::date
       OR (lower(slot) AT TIME ZONE 'Asia/Kolkata')::time < TIME '06:00:00'
       OR (upper(slot) AT TIME ZONE 'Asia/Kolkata')::time > TIME '20:00:00'

    UNION ALL

    -- Check 4: Invalid lesson durations (car != 45/60 min, scooter != 30 min)
    SELECT
        4,
        'invalid_durations',
        COUNT(*)::bigint
    FROM lessons
    WHERE (vehicle_kind = 'car' AND (upper(slot) - lower(slot)) NOT IN (INTERVAL '45 minutes', INTERVAL '60 minutes'))
       OR (vehicle_kind = 'scooter' AND (upper(slot) - lower(slot)) <> INTERVAL '30 minutes')

    UNION ALL

    -- Check 5: Driving tests booked before the 30-day LL waiting period
    SELECT
        5,
        'early_test_bookings',
        COUNT(*)::bigint
    FROM licence_tracking
    WHERE stage = 'test_booked'
      AND (
          ll_issued_date IS NULL
          OR test_date IS NULL
          OR test_date < (ll_issued_date + INTERVAL '30 days')::date
      )

    UNION ALL

    -- Check 6: Enrollments with negative remaining lesson credits
    SELECT
        6,
        'negative_lessons_remaining',
        COUNT(*)::bigint
    FROM enrollments
    WHERE lessons_remaining < 0

    UNION ALL

    -- Check 7: Duplicate client_id or lesson_id entries in lesson_notes
    SELECT
        7,
        'duplicate_offline_notes',
        (
            (SELECT COUNT(*) FROM (
                SELECT client_id
                FROM lesson_notes
                GROUP BY client_id
                HAVING COUNT(*) > 1
            ) dup_client)
            +
            (SELECT COUNT(*) FROM (
                SELECT lesson_id
                FROM lesson_notes
                GROUP BY lesson_id
                HAVING COUNT(*) > 1
            ) dup_lesson)
        )::bigint
)
SELECT
    check_name,
    violation_count,
    CASE WHEN violation_count = 0 THEN 'PASS' ELSE 'FAIL' END AS status
FROM checks
ORDER BY check_order;

