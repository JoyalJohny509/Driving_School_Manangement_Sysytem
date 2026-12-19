-- Driving School Management System — Functions & Triggers (Users Hub + Loginless Parent Tracking)

-- ============================================================================
-- 0. Trigger: Auto-update users.updated_at on UPDATE
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION fn_set_updated_at();

-- ============================================================================
-- 1. Trigger: Maintain enrollments.lessons_remaining from lessons lifecycle
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_adjust_enrollment_lessons()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_old_consumed BOOLEAN := FALSE;
    v_new_consumed BOOLEAN := FALSE;
BEGIN
    IF TG_OP IN ('UPDATE', 'DELETE') THEN
        v_old_consumed := (
            OLD.enrollment_id IS NOT NULL
            AND NOT OLD.is_extra_lesson
            AND OLD.status IN ('scheduled', 'completed', 'late_cancelled', 'reassigned')
        );
    END IF;

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_new_consumed := (
            NEW.enrollment_id IS NOT NULL
            AND NOT NEW.is_extra_lesson
            AND NEW.status IN ('scheduled', 'completed', 'late_cancelled', 'reassigned')
        );
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF v_new_consumed THEN
            UPDATE enrollments
               SET lessons_remaining = lessons_remaining - 1
             WHERE id = NEW.enrollment_id
               AND lessons_remaining > 0;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'No lessons remaining for enrollment %', NEW.enrollment_id
                    USING ERRCODE = 'check_violation';
            END IF;
        END IF;
        RETURN NEW;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF v_old_consumed THEN
            UPDATE enrollments
               SET lessons_remaining = LEAST(total_lessons, lessons_remaining + 1)
             WHERE id = OLD.enrollment_id;
        END IF;
        RETURN OLD;
    END IF;

    IF v_old_consumed AND v_new_consumed AND OLD.enrollment_id = NEW.enrollment_id THEN
        RETURN NEW;
    END IF;

    IF v_old_consumed THEN
        UPDATE enrollments
           SET lessons_remaining = LEAST(total_lessons, lessons_remaining + 1)
         WHERE id = OLD.enrollment_id;
    END IF;

    IF v_new_consumed THEN
        UPDATE enrollments
           SET lessons_remaining = lessons_remaining - 1
         WHERE id = NEW.enrollment_id
           AND lessons_remaining > 0;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No lessons remaining for enrollment %', NEW.enrollment_id
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lessons_adjust_remaining ON lessons;
CREATE TRIGGER trg_lessons_adjust_remaining
    AFTER INSERT OR UPDATE OF status, is_extra_lesson, enrollment_id OR DELETE
    ON lessons
    FOR EACH ROW
    EXECUTE FUNCTION fn_adjust_enrollment_lessons();

-- ============================================================================
-- 2. Trigger: Auto-compute LL waiting & expiry dates + enforce 30-day rule
-- ============================================================================

CREATE OR REPLACE FUNCTION fn_licence_tracking_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.ll_issued_date IS NOT NULL THEN
        NEW.earliest_test_date := (NEW.ll_issued_date + INTERVAL '30 days')::date;
        NEW.ll_expiry_date     := (NEW.ll_issued_date + INTERVAL '6 months')::date;
    ELSE
        NEW.earliest_test_date := NULL;
        NEW.ll_expiry_date     := NULL;
    END IF;

    IF NEW.stage = 'test_booked' THEN
        IF NEW.earliest_test_date IS NULL THEN
            RAISE EXCEPTION 'Cannot set stage to test_booked without ll_issued_date'
                USING ERRCODE = 'check_violation';
        END IF;
        IF NEW.test_date IS NULL THEN
            RAISE EXCEPTION 'test_date is required when stage is test_booked'
                USING ERRCODE = 'check_violation';
        END IF;
        IF NEW.test_date < NEW.earliest_test_date THEN
            RAISE EXCEPTION 'Driving test date (%) is before earliest_test_date (%) — 30-day LL rule violated',
                NEW.test_date, NEW.earliest_test_date
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_licence_tracking_dates ON licence_tracking;
CREATE TRIGGER trg_licence_tracking_dates
    BEFORE INSERT OR UPDATE
    ON licence_tracking
    FOR EACH ROW
    EXECUTE FUNCTION fn_licence_tracking_rules();

-- ============================================================================
-- 3. Function: find_free_slots
-- ============================================================================

CREATE OR REPLACE FUNCTION find_free_slots(
    p_date             DATE,
    p_vehicle_kind     vehicle_type,
    p_woman_instructor BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    instructor_id UUID,
    vehicle_id    UUID,
    slot          TSTZRANGE
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_duration  INTERVAL;
    v_day_start TIMESTAMPTZ;
    v_day_end   TIMESTAMPTZ;
BEGIN
    v_duration := CASE
        WHEN p_vehicle_kind = 'car' THEN INTERVAL '45 minutes'
        ELSE INTERVAL '30 minutes'
    END;

    v_day_start := (p_date::timestamp + TIME '06:00:00') AT TIME ZONE 'Asia/Kolkata';
    v_day_end   := (p_date::timestamp + TIME '20:00:00') AT TIME ZONE 'Asia/Kolkata';

    RETURN QUERY
    WITH candidate_slots AS (
        SELECT tstzrange(gs, gs + v_duration, '[)') AS slot
        FROM generate_series(v_day_start, v_day_end - v_duration, v_duration) AS gs
    )
    SELECT
        ip.user_id AS instructor_id,
        v.id       AS vehicle_id,
        cs.slot
    FROM candidate_slots cs
    JOIN instructor_profiles ip
      ON ip.is_available = TRUE
     AND (lower(cs.slot) AT TIME ZONE 'Asia/Kolkata')::time >= ip.shift_start
     AND (upper(cs.slot) AT TIME ZONE 'Asia/Kolkata')::time <= ip.shift_end
     AND (NOT p_woman_instructor OR lower(COALESCE(ip.gender, '')) IN ('female', 'woman', 'f'))
    JOIN users iu
      ON iu.id = ip.user_id
     AND iu.is_active = TRUE
    JOIN vehicles v
      ON v.is_available = TRUE
     AND v.vehicle_kind = p_vehicle_kind
    WHERE NOT EXISTS (
        SELECT 1
        FROM lessons l
        WHERE l.instructor_id = ip.user_id
          AND l.status IN ('scheduled', 'reassigned')
          AND l.slot && cs.slot
    )
      AND NOT EXISTS (
        SELECT 1
        FROM lessons l
        WHERE l.vehicle_id = v.id
          AND l.status IN ('scheduled', 'reassigned')
          AND l.slot && cs.slot
    )
    ORDER BY lower(cs.slot), ip.user_id, v.id;
END;
$$;

-- ============================================================================
-- 4. Function: get_affected_lessons
-- ============================================================================

CREATE OR REPLACE FUNCTION get_affected_lessons(
    p_vehicle_id    UUID,
    p_instructor_id UUID,
    p_from          TIMESTAMPTZ,
    p_to            TIMESTAMPTZ
)
RETURNS TABLE (
    lesson_id       UUID,
    learner_id      UUID,
    learner_name    TEXT,
    learner_phone   TEXT,
    instructor_id   UUID,
    instructor_name TEXT,
    vehicle_id      UUID,
    reg_number      TEXT,
    vehicle_kind    vehicle_type,
    slot            TSTZRANGE,
    status          lesson_status,
    home_pickup     BOOLEAN
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        l.id          AS lesson_id,
        l.learner_id,
        lu.full_name  AS learner_name,
        lu.phone      AS learner_phone,
        l.instructor_id,
        iu.full_name  AS instructor_name,
        l.vehicle_id,
        v.reg_number,
        l.vehicle_kind,
        l.slot,
        l.status,
        l.home_pickup
    FROM lessons l
    JOIN learner_profiles lp    ON lp.user_id = l.learner_id
    JOIN users lu               ON lu.id = lp.user_id
    JOIN instructor_profiles ip ON ip.user_id = l.instructor_id
    JOIN users iu               ON iu.id = ip.user_id
    JOIN vehicles v             ON v.id = l.vehicle_id
    WHERE (p_vehicle_id IS NOT NULL OR p_instructor_id IS NOT NULL)
      AND l.status IN ('scheduled', 'reassigned')
      AND l.slot && tstzrange(p_from, p_to, '[)')
      AND (
          (p_vehicle_id IS NOT NULL AND l.vehicle_id = p_vehicle_id)
          OR (p_instructor_id IS NOT NULL AND l.instructor_id = p_instructor_id)
      )
    ORDER BY lower(l.slot);
$$;

-- ============================================================================
-- 5. Function: trace_fine_driver
-- ============================================================================

CREATE OR REPLACE FUNCTION trace_fine_driver(
    p_vehicle_id UUID,
    p_fine_time  TIMESTAMPTZ
)
RETURNS TABLE (
    lesson_id       UUID,
    instructor_id   UUID,
    instructor_name TEXT,
    learner_id      UUID,
    learner_name    TEXT,
    learner_phone   TEXT,
    reg_number      TEXT,
    slot            TSTZRANGE,
    status          lesson_status
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        l.id         AS lesson_id,
        l.instructor_id,
        iu.full_name AS instructor_name,
        l.learner_id,
        lu.full_name AS learner_name,
        lu.phone     AS learner_phone,
        v.reg_number,
        l.slot,
        l.status
    FROM lessons l
    JOIN instructor_profiles ip ON ip.user_id = l.instructor_id
    JOIN users iu               ON iu.id = ip.user_id
    JOIN learner_profiles lp    ON lp.user_id = l.learner_id
    JOIN users lu               ON lu.id = lp.user_id
    JOIN vehicles v             ON v.id = l.vehicle_id
    WHERE l.vehicle_id = p_vehicle_id
      AND l.slot @> p_fine_time
      AND l.status IN ('completed', 'scheduled', 'reassigned')
    ORDER BY CASE l.status
        WHEN 'completed'  THEN 1
        WHEN 'scheduled'  THEN 2
        WHEN 'reassigned' THEN 3
    END
    LIMIT 1;
$$;
