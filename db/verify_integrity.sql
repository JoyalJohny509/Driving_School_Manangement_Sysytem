-- Driving School Management System — Integrity Verification (Users Hub + Loginless Parent Codes)

WITH checks AS (
    SELECT 'table_count_is_22' AS check_name,
           ABS((
               SELECT COUNT(*) FROM information_schema.tables
               WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
           ) - 22) AS violation_count
    UNION ALL
    SELECT 'no_old_learners_or_instructors',
           (
               SELECT COUNT(*) FROM information_schema.tables
               WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
                 AND table_name IN ('learners', 'instructors', 'parent_student_links')
           )
    UNION ALL
    SELECT 'no_parent_role_enum',
           (
               SELECT COUNT(*) FROM pg_enum e
               JOIN pg_type t ON t.oid = e.enumtypid
               WHERE t.typname = 'user_role' AND e.enumlabel = 'parent'
           )
    UNION ALL
    SELECT 'no_duplicate_identity_columns',
           (
               SELECT COUNT(*) FROM information_schema.columns
               WHERE table_schema = 'public'
                 AND table_name IN ('learner_profiles', 'instructor_profiles')
                 AND column_name IN ('full_name', 'phone', 'email')
           )
    UNION ALL
    SELECT 'learner_profiles_missing_role',
           (
               SELECT COUNT(*) FROM learner_profiles lp
               WHERE NOT EXISTS (
                   SELECT 1 FROM user_roles ur
                   JOIN roles r ON r.id = ur.role_id
                   WHERE ur.user_id = lp.user_id AND r.name = 'learner'
               )
           )
    UNION ALL
    SELECT 'instructor_profiles_missing_role',
           (
               SELECT COUNT(*) FROM instructor_profiles ip
               WHERE NOT EXISTS (
                   SELECT 1 FROM user_roles ur
                   JOIN roles r ON r.id = ur.role_id
                   WHERE ur.user_id = ip.user_id AND r.name = 'instructor'
               )
           )
    UNION ALL
    SELECT 'invalid_or_missing_progress_code',
           (
               SELECT COUNT(*) FROM learner_profiles
               WHERE progress_code IS NULL
                  OR progress_code !~ '^FG-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$'
           )
    UNION ALL
    SELECT 'duplicate_progress_code',
           (SELECT COUNT(*) - COUNT(DISTINCT progress_code) FROM learner_profiles)
    UNION ALL
    SELECT 'invalid_share_version',
           (SELECT COUNT(*) FROM learner_profiles WHERE share_version < 1)
    UNION ALL
    SELECT 'missing_active_admin_owner',
           CASE WHEN EXISTS (
               SELECT 1 FROM users u
               JOIN user_roles ur ON ur.user_id = u.id
               JOIN roles r ON r.id = ur.role_id
               WHERE r.name = 'owner' AND r.is_admin = TRUE AND u.is_active = TRUE
           ) THEN 0 ELSE 1 END
    UNION ALL
    SELECT 'instructor_overlaps',
           (
               SELECT COUNT(*) FROM lessons a
               JOIN lessons b
                 ON a.id < b.id AND a.instructor_id = b.instructor_id AND a.slot && b.slot
               WHERE a.status IN ('scheduled', 'reassigned') AND b.status IN ('scheduled', 'reassigned')
           )
    UNION ALL
    SELECT 'vehicle_overlaps',
           (
               SELECT COUNT(*) FROM lessons a
               JOIN lessons b
                 ON a.id < b.id AND a.vehicle_id = b.vehicle_id AND a.slot && b.slot
               WHERE a.status IN ('scheduled', 'reassigned') AND b.status IN ('scheduled', 'reassigned')
           )
    UNION ALL
    SELECT 'out_of_hours_lessons',
           (
               SELECT COUNT(*) FROM lessons
               WHERE (lower(slot) AT TIME ZONE 'Asia/Kolkata')::date <> (upper(slot) AT TIME ZONE 'Asia/Kolkata')::date
                  OR (lower(slot) AT TIME ZONE 'Asia/Kolkata')::time < TIME '06:00:00'
                  OR (upper(slot) AT TIME ZONE 'Asia/Kolkata')::time > TIME '20:00:00'
           )
    UNION ALL
    SELECT 'invalid_durations',
           (
               SELECT COUNT(*) FROM lessons
               WHERE NOT (
                   (vehicle_kind = 'car' AND (upper(slot) - lower(slot)) IN (INTERVAL '45 minutes', INTERVAL '60 minutes'))
                   OR (vehicle_kind = 'scooter' AND (upper(slot) - lower(slot)) = INTERVAL '30 minutes')
               )
           )
    UNION ALL
    SELECT 'early_test_bookings',
           (
               SELECT COUNT(*) FROM licence_tracking
               WHERE stage = 'test_booked'
                 AND (ll_issued_date IS NULL OR test_date IS NULL OR test_date < (ll_issued_date + INTERVAL '30 days')::date)
           )
    UNION ALL
    SELECT 'negative_lessons_remaining',
           (SELECT COUNT(*) FROM enrollments WHERE lessons_remaining < 0)
    UNION ALL
    SELECT 'duplicate_offline_notes',
           (
               (SELECT COUNT(*) - COUNT(DISTINCT client_id) FROM lesson_notes)
               + (SELECT COUNT(*) - COUNT(DISTINCT lesson_id) FROM lesson_notes)
           )
)
SELECT check_name,
       violation_count,
       CASE WHEN violation_count = 0 THEN 'PASS' ELSE 'FAIL' END AS status
FROM checks;

-- Negative constraint proofs (rolled back inside subtransactions)
DO $$
DECLARE
    v_lesson       RECORD;
    v_zero_enr     RECORD;
    v_ll           RECORD;
    v_note         RECORD;
    v_other_lesson UUID;
    v_pay_lr       UUID;
BEGIN
    SELECT * INTO v_lesson FROM lessons WHERE status = 'scheduled' LIMIT 1;

    BEGIN
        INSERT INTO lessons (enrollment_id, learner_id, instructor_id, vehicle_id, vehicle_kind, slot, status, is_extra_lesson)
        VALUES (v_lesson.enrollment_id, v_lesson.learner_id, v_lesson.instructor_id, v_lesson.vehicle_id, v_lesson.vehicle_kind, v_lesson.slot, 'scheduled', TRUE);
        RAISE EXCEPTION 'neg_overlap_lesson did not fail';
    EXCEPTION WHEN exclusion_violation THEN
        RAISE NOTICE 'neg_overlap_lesson: PASS (SQLSTATE %)', SQLSTATE;
    END;

    BEGIN
        INSERT INTO lessons (enrollment_id, learner_id, instructor_id, vehicle_id, vehicle_kind, slot, status, is_extra_lesson)
        VALUES (
            v_lesson.enrollment_id, v_lesson.learner_id, v_lesson.instructor_id, v_lesson.vehicle_id, 'car',
            tstzrange((CURRENT_DATE + 30)::timestamp AT TIME ZONE 'Asia/Kolkata' + INTERVAL '10 hours',
                      (CURRENT_DATE + 30)::timestamp AT TIME ZONE 'Asia/Kolkata' + INTERVAL '10 hours 30 minutes', '[)'),
            'scheduled', TRUE
        );
        RAISE EXCEPTION 'neg_invalid_duration did not fail';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'neg_invalid_duration: PASS (SQLSTATE %)', SQLSTATE;
    END;

    BEGIN
        INSERT INTO lessons (enrollment_id, learner_id, instructor_id, vehicle_id, vehicle_kind, slot, status, is_extra_lesson)
        VALUES (
            v_lesson.enrollment_id, v_lesson.learner_id, v_lesson.instructor_id, v_lesson.vehicle_id, 'car',
            tstzrange((CURRENT_DATE + 30)::timestamp AT TIME ZONE 'Asia/Kolkata' + INTERVAL '21 hours',
                      (CURRENT_DATE + 30)::timestamp AT TIME ZONE 'Asia/Kolkata' + INTERVAL '21 hours 45 minutes', '[)'),
            'scheduled', TRUE
        );
        RAISE EXCEPTION 'neg_out_of_hours did not fail';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'neg_out_of_hours: PASS (SQLSTATE %)', SQLSTATE;
    END;

    SELECT id, learner_id INTO v_zero_enr FROM enrollments WHERE lessons_remaining = 0 LIMIT 1;
    IF v_zero_enr.id IS NULL THEN
        SELECT id, learner_id INTO v_zero_enr FROM enrollments LIMIT 1;
        UPDATE enrollments SET lessons_remaining = 0 WHERE id = v_zero_enr.id;
    END IF;
    BEGIN
        INSERT INTO lessons (enrollment_id, learner_id, instructor_id, vehicle_id, vehicle_kind, slot, status, is_extra_lesson)
        VALUES (
            v_zero_enr.id, v_zero_enr.learner_id, v_lesson.instructor_id, v_lesson.vehicle_id, 'car',
            tstzrange((CURRENT_DATE + 31)::timestamp AT TIME ZONE 'Asia/Kolkata' + INTERVAL '11 hours',
                      (CURRENT_DATE + 31)::timestamp AT TIME ZONE 'Asia/Kolkata' + INTERVAL '11 hours 45 minutes', '[)'),
            'scheduled', FALSE
        );
        RAISE EXCEPTION 'neg_zero_credits did not fail';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'neg_zero_credits: PASS (SQLSTATE %)', SQLSTATE;
    END;

    SELECT * INTO v_ll FROM licence_tracking WHERE ll_issued_date IS NOT NULL LIMIT 1;
    BEGIN
        UPDATE licence_tracking SET stage = 'test_booked', test_date = v_ll.ll_issued_date + INTERVAL '10 days'
        WHERE id = v_ll.id;
        RAISE EXCEPTION 'neg_ll_30_day_wait did not fail';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'neg_ll_30_day_wait: PASS (SQLSTATE %)', SQLSTATE;
    END;

    SELECT learner_id INTO v_pay_lr FROM payments LIMIT 1;
    BEGIN
        INSERT INTO invoices (payment_id, learner_id, school_fee, gst_amount, rto_fee, total_amount)
        VALUES (gen_random_uuid(), v_pay_lr, 1000, 180, 500, 9999);
        RAISE EXCEPTION 'neg_bad_invoice_sum did not fail';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'neg_bad_invoice_sum: PASS (SQLSTATE %)', SQLSTATE;
    END;

    SELECT * INTO v_note FROM lesson_notes LIMIT 1;
    SELECT l.id INTO v_other_lesson FROM lessons l LEFT JOIN lesson_notes ln ON ln.lesson_id = l.id WHERE ln.id IS NULL LIMIT 1;
    BEGIN
        INSERT INTO lesson_notes (lesson_id, instructor_id, learner_id, client_id, skills_practised, rating, notes)
        VALUES (v_other_lesson, v_note.instructor_id, v_note.learner_id, v_note.client_id, '[]'::jsonb, 4, 'dup');
        RAISE EXCEPTION 'neg_dup_client_id did not fail';
    EXCEPTION WHEN unique_violation THEN
        RAISE NOTICE 'neg_dup_client_id: PASS (SQLSTATE %)', SQLSTATE;
    END;
END
$$;
