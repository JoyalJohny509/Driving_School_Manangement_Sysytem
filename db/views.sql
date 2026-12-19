-- Driving School Management System — Views (Users Hub + Loginless Parent Tracking)

-- 1. Income per course
CREATE OR REPLACE VIEW v_income_per_course AS
SELECT
    c.id                                             AS course_id,
    c.name                                           AS course_name,
    c.vehicle_kind,
    COUNT(DISTINCT p.id)                             AS payment_count,
    COALESCE(SUM(p.amount), 0)::numeric(12, 2)       AS total_income,
    COALESCE(SUM(inv.school_fee), 0)::numeric(12, 2) AS school_fee_total,
    COALESCE(SUM(inv.gst_amount), 0)::numeric(12, 2) AS gst_total,
    COALESCE(SUM(inv.rto_fee), 0)::numeric(12, 2)    AS rto_fee_total
FROM courses c
LEFT JOIN enrollments e ON e.course_id = c.id
LEFT JOIN payments p
       ON p.enrollment_id = e.id
      AND p.status = 'paid'
LEFT JOIN invoices inv ON inv.payment_id = p.id
GROUP BY c.id, c.name, c.vehicle_kind
ORDER BY total_income DESC;

-- 2. Income per payment mode
CREATE OR REPLACE VIEW v_income_per_payment_mode AS
SELECT
    p.mode,
    COUNT(p.id)                                AS payment_count,
    COALESCE(SUM(p.amount), 0)::numeric(12, 2) AS total_amount
FROM payments p
WHERE p.status = 'paid'
GROUP BY p.mode
ORDER BY total_amount DESC;

-- 3. Outstanding dues per active enrollment
CREATE OR REPLACE VIEW v_outstanding_dues AS
WITH enrollment_payments AS (
    SELECT
        p.enrollment_id,
        SUM(p.amount) AS total_paid
    FROM payments p
    WHERE p.status = 'paid'
      AND p.enrollment_id IS NOT NULL
      AND p.category IN ('course_fee', 'refresher', 'licence_service')
    GROUP BY p.enrollment_id
)
SELECT
    lp.user_id                                                                       AS learner_id,
    u.full_name,
    u.phone,
    e.id                                                                             AS enrollment_id,
    c.name                                                                           AS course_name,
    (c.fee_amount + ROUND(c.fee_amount * 0.18, 2) + c.rto_fee_amount)::numeric(12,2) AS expected_total,
    COALESCE(ep.total_paid, 0)::numeric(12, 2)                                       AS total_paid,
    GREATEST(
        (c.fee_amount + ROUND(c.fee_amount * 0.18, 2) + c.rto_fee_amount) - COALESCE(ep.total_paid, 0),
        0
    )::numeric(12, 2)                                                                AS outstanding_due
FROM enrollments e
JOIN learner_profiles lp ON lp.user_id = e.learner_id
JOIN users u             ON u.id = lp.user_id
JOIN courses c           ON c.id = e.course_id
LEFT JOIN enrollment_payments ep ON ep.enrollment_id = e.id
WHERE e.status <> 'cancelled'
  AND (c.fee_amount + ROUND(c.fee_amount * 0.18, 2) + c.rto_fee_amount) > COALESCE(ep.total_paid, 0)
ORDER BY outstanding_due DESC;

-- 4. Cost per vehicle
CREATE OR REPLACE VIEW v_cost_per_vehicle AS
WITH cost_agg AS (
    SELECT
        vehicle_id,
        SUM(CASE WHEN lower(cost_type) = 'fuel' THEN amount ELSE 0 END)                  AS fuel_cost,
        SUM(CASE WHEN lower(cost_type) IN ('service', 'repair', 'tyre') THEN amount ELSE 0 END) AS service_cost,
        SUM(CASE WHEN lower(cost_type) NOT IN ('fuel', 'service', 'repair', 'tyre') THEN amount ELSE 0 END) AS other_cost,
        SUM(amount)                                                                      AS maintenance_total
    FROM vehicle_costs
    GROUP BY vehicle_id
),
fine_agg AS (
    SELECT
        vehicle_id,
        SUM(amount) AS fines_total
    FROM fines
    GROUP BY vehicle_id
)
SELECT
    v.id                                                                      AS vehicle_id,
    v.reg_number,
    v.model,
    v.vehicle_kind,
    v.breakdown_count,
    COALESCE(ca.fuel_cost, 0)::numeric(12, 2)                                 AS total_fuel_cost,
    COALESCE(ca.service_cost, 0)::numeric(12, 2)                              AS total_service_cost,
    COALESCE(ca.other_cost, 0)::numeric(12, 2)                                AS total_other_cost,
    COALESCE(ca.maintenance_total, 0)::numeric(12, 2)                         AS total_maintenance_cost,
    COALESCE(fa.fines_total, 0)::numeric(12, 2)                               AS total_fines,
    (COALESCE(ca.maintenance_total, 0) + COALESCE(fa.fines_total, 0))::numeric(12, 2) AS total_cost
FROM vehicles v
LEFT JOIN cost_agg ca ON ca.vehicle_id = v.id
LEFT JOIN fine_agg fa ON fa.vehicle_id = v.id
ORDER BY total_cost DESC;

-- 5. Lead conversion rate
CREATE OR REPLACE VIEW v_conversion_rate AS
SELECT
    COUNT(*)                                                 AS total_leads,
    COUNT(*) FILTER (WHERE stage = 'converted')              AS converted_leads,
    COUNT(*) FILTER (WHERE stage = 'lost')                   AS lost_leads,
    COUNT(*) FILTER (WHERE stage IN ('new', 'trial_booked')) AS active_leads,
    ROUND(
        100.0 * COUNT(*) FILTER (WHERE stage = 'converted') / NULLIF(COUNT(*), 0),
        2
    )                                                        AS conversion_rate_pct
FROM leads;

-- 6. First-attempt driving test pass rate
CREATE OR REPLACE VIEW v_first_attempt_pass_rate AS
SELECT
    COUNT(*) FILTER (WHERE stage IN ('passed', 'failed'))          AS total_tested,
    COUNT(*) FILTER (WHERE stage = 'passed' AND attempt_count = 1) AS passed_first_attempt,
    COUNT(*) FILTER (WHERE stage = 'failed')                       AS currently_failed,
    ROUND(
        100.0 * COUNT(*) FILTER (WHERE stage = 'passed' AND attempt_count = 1)
        / NULLIF(COUNT(*) FILTER (WHERE stage IN ('passed', 'failed')), 0),
        2
    )                                                              AS first_attempt_pass_rate_pct
FROM licence_tracking;

-- 7. User directory view (for Owner admin table)
CREATE OR REPLACE VIEW v_user_directory AS
SELECT
    u.id,
    u.full_name,
    u.phone,
    u.email,
    u.is_active,
    (u.password_hash IS NOT NULL) AS has_password,
    COALESCE(
        ARRAY_AGG(r.name::text ORDER BY r.id) FILTER (WHERE r.id IS NOT NULL),
        ARRAY[]::text[]
    ) AS roles,
    BOOL_OR(COALESCE(r.is_admin, FALSE)) AS is_admin,
    u.created_at,
    u.updated_at
FROM users u
LEFT JOIN user_roles ur ON ur.user_id = u.id
LEFT JOIN roles r       ON r.id = ur.role_id
GROUP BY u.id
ORDER BY u.created_at DESC;
