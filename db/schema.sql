-- Driving School Management System — PostgreSQL 16 Schema (Users Hub + Loginless Parent Tracking)
-- 22 normalized tables with `users` as the central identity hub (no `parent` login role).
-- Requires extensions from db/init/00_extensions.sql: btree_gist, pg_stat_statements

-- ============================================================================
-- ENUMS
-- ============================================================================

CREATE TYPE user_role AS ENUM (
    'owner',
    'office',
    'instructor',
    'learner'
);

CREATE TYPE vehicle_type AS ENUM (
    'car',
    'scooter'
);

CREATE TYPE lesson_status AS ENUM (
    'scheduled',
    'completed',
    'cancelled',
    'late_cancelled',
    'reassigned'
);

CREATE TYPE lead_stage AS ENUM (
    'new',
    'contacted',
    'trial_booked',
    'converted',
    'lost'
);

CREATE TYPE licence_stage AS ENUM (
    'docs_collected',
    'll_applied',
    'll_issued',
    'waiting_30_days',
    'test_booked',
    'passed',
    'failed'
);

CREATE TYPE payment_mode AS ENUM (
    'cash',
    'card',
    'upi'
);

CREATE TYPE revenue_category AS ENUM (
    'course_fee',
    'extra_lesson',
    'licence_service',
    'refresher'
);

-- ============================================================================
-- HUB & ROLE TABLES (5 tables + leads — zero duplicated full_name/phone/email outside users)
-- ============================================================================

-- 1. users (central identity hub)
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name     TEXT NOT NULL,
    phone         TEXT NOT NULL UNIQUE,
    email         TEXT UNIQUE,
    password_hash TEXT,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. roles
CREATE TABLE roles (
    id          SMALLSERIAL PRIMARY KEY,
    name        user_role NOT NULL UNIQUE,
    is_admin    BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT
);

-- 3. user_roles (many-to-many role assignments)
CREATE TABLE user_roles (
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id     SMALLINT NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, role_id)
);

-- 4. leads (FK to learner_profiles added after learner_profiles is created)
CREATE TABLE leads (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name            TEXT NOT NULL,
    phone                TEXT NOT NULL,
    source               TEXT,
    vehicle_wanted       vehicle_type,
    has_ll               BOOLEAN NOT NULL DEFAULT FALSE,
    pickup_address       TEXT,
    stage                lead_stage NOT NULL DEFAULT 'new',
    follow_up_at         TIMESTAMPTZ,
    notes                TEXT,
    converted_learner_id UUID,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. learner_profiles (shared PK with users + loginless parent progress code)
CREATE TABLE learner_profiles (
    user_id        UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    lead_id        UUID REFERENCES leads(id) ON DELETE SET NULL,
    address        TEXT,
    dob            DATE,
    gender         TEXT,
    docs_complete  BOOLEAN NOT NULL DEFAULT FALSE,
    guardian_name  TEXT,
    guardian_phone TEXT,
    progress_code  TEXT UNIQUE,
    share_version  INT NOT NULL DEFAULT 1 CHECK (share_version >= 1)
);

ALTER TABLE leads
    ADD CONSTRAINT fk_leads_converted_learner
    FOREIGN KEY (converted_learner_id) REFERENCES learner_profiles(user_id) ON DELETE SET NULL;

-- 6. instructor_profiles (shared PK with users)
CREATE TABLE instructor_profiles (
    user_id      UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    gender       TEXT,
    shift_start  TIME NOT NULL,
    shift_end    TIME NOT NULL,
    hourly_rate  NUMERIC(10, 2) NOT NULL CHECK (hourly_rate >= 0),
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT instructor_profiles_valid_shift CHECK (shift_end > shift_start)
);

-- ============================================================================
-- DOMAIN TABLES (16 tables — total 22 tables)
-- ============================================================================

-- 7. documents
CREATE TABLE documents (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id  UUID NOT NULL REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    doc_type    TEXT NOT NULL,
    file_path   TEXT NOT NULL,
    verified    BOOLEAN NOT NULL DEFAULT FALSE,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 8. courses (vehicle_kind is NULL for Combo Car+Scooter courses)
CREATE TABLE courses (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name             TEXT NOT NULL UNIQUE,
    vehicle_kind     vehicle_type,
    total_lessons    INT NOT NULL CHECK (total_lessons > 0),
    fee_amount       NUMERIC(10, 2) NOT NULL CHECK (fee_amount >= 0),
    rto_fee_amount   NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (rto_fee_amount >= 0),
    extra_lesson_fee NUMERIC(10, 2) NOT NULL DEFAULT 450.00 CHECK (extra_lesson_fee >= 0),
    is_active        BOOLEAN NOT NULL DEFAULT TRUE
);

-- 9. enrollments
CREATE TABLE enrollments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id        UUID NOT NULL REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    course_id         UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
    total_lessons     INT NOT NULL CHECK (total_lessons > 0),
    lessons_remaining INT NOT NULL CHECK (lessons_remaining >= 0),
    signature_path    TEXT,
    enrolled_pdf_path TEXT,
    status            TEXT NOT NULL DEFAULT 'active'
                      CHECK (status IN ('active', 'completed', 'cancelled', 'paused')),
    enrolled_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT enrollments_remaining_lte_total CHECK (lessons_remaining <= total_lessons)
);

-- 10. vehicles
CREATE TABLE vehicles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reg_number      TEXT NOT NULL UNIQUE,
    model           TEXT NOT NULL,
    vehicle_kind    vehicle_type NOT NULL,
    is_available    BOOLEAN NOT NULL DEFAULT TRUE,
    breakdown_count INT NOT NULL DEFAULT 0 CHECK (breakdown_count >= 0)
);

-- 11. lessons
CREATE TABLE lessons (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id   UUID REFERENCES enrollments(id) ON DELETE SET NULL,
    learner_id      UUID NOT NULL REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    instructor_id   UUID NOT NULL REFERENCES instructor_profiles(user_id) ON DELETE RESTRICT,
    vehicle_id      UUID NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
    vehicle_kind    vehicle_type NOT NULL,
    slot            TSTZRANGE NOT NULL,
    status          lesson_status NOT NULL DEFAULT 'scheduled',
    home_pickup     BOOLEAN NOT NULL DEFAULT FALSE,
    is_extra_lesson BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT lessons_slot_canonical CHECK (
        NOT isempty(slot)
        AND NOT lower_inf(slot)
        AND NOT upper_inf(slot)
        AND lower_inc(slot)
        AND NOT upper_inc(slot)
    ),
    CONSTRAINT lessons_slot_within_ist_hours CHECK (
        (lower(slot) AT TIME ZONE 'Asia/Kolkata')::date = (upper(slot) AT TIME ZONE 'Asia/Kolkata')::date
        AND (lower(slot) AT TIME ZONE 'Asia/Kolkata')::time >= TIME '06:00:00'
        AND (upper(slot) AT TIME ZONE 'Asia/Kolkata')::time <= TIME '20:00:00'
    ),
    CONSTRAINT lessons_slot_duration CHECK (
        (vehicle_kind = 'car' AND (upper(slot) - lower(slot)) IN (INTERVAL '45 minutes', INTERVAL '60 minutes'))
        OR (vehicle_kind = 'scooter' AND (upper(slot) - lower(slot)) = INTERVAL '30 minutes')
    ),
    CONSTRAINT no_instructor_overlap EXCLUDE USING gist (
        instructor_id WITH =,
        slot WITH &&
    ) WHERE (status IN ('scheduled', 'reassigned')),
    CONSTRAINT no_vehicle_overlap EXCLUDE USING gist (
        vehicle_id WITH =,
        slot WITH &&
    ) WHERE (status IN ('scheduled', 'reassigned'))
);

-- 12. lesson_notes (client_id UNIQUE for idempotent offline PWA sync)
CREATE TABLE lesson_notes (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id        UUID NOT NULL UNIQUE REFERENCES lessons(id) ON DELETE CASCADE,
    instructor_id    UUID NOT NULL REFERENCES instructor_profiles(user_id) ON DELETE RESTRICT,
    learner_id       UUID NOT NULL REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    client_id        UUID NOT NULL UNIQUE,
    skills_practised JSONB NOT NULL DEFAULT '[]'::jsonb
                     CHECK (jsonb_typeof(skills_practised) = 'array'),
    rating           INT CHECK (rating BETWEEN 1 AND 5),
    notes            TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. licence_tracking
CREATE TABLE licence_tracking (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id         UUID NOT NULL UNIQUE REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    stage              licence_stage NOT NULL DEFAULT 'docs_collected',
    ll_number          TEXT,
    ll_issued_date     DATE,
    earliest_test_date DATE,
    ll_expiry_date     DATE,
    test_date          DATE,
    test_vehicle_id    UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    attempt_count      INT NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. payments
CREATE TABLE payments (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID REFERENCES enrollments(id) ON DELETE SET NULL,
    learner_id    UUID NOT NULL REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    amount        NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    category      revenue_category NOT NULL,
    mode          payment_mode NOT NULL,
    reference_no  TEXT,
    status        TEXT NOT NULL DEFAULT 'paid'
                  CHECK (status IN ('pending', 'paid', 'refunded', 'failed')),
    paid_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. invoices
CREATE TABLE invoices (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number SERIAL UNIQUE,
    payment_id     UUID NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,
    learner_id     UUID NOT NULL REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    school_fee     NUMERIC(10, 2) NOT NULL CHECK (school_fee >= 0),
    gst_amount     NUMERIC(10, 2) NOT NULL CHECK (gst_amount >= 0),
    rto_fee        NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (rto_fee >= 0),
    total_amount   NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
    pdf_path       TEXT,
    issued_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT invoices_total_matches_parts CHECK (total_amount = school_fee + gst_amount + rto_fee)
);

-- 16. vehicle_costs
CREATE TABLE vehicle_costs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    cost_type   TEXT NOT NULL,
    amount      NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
    description TEXT,
    incurred_on DATE NOT NULL DEFAULT CURRENT_DATE
);

-- 17. vehicle_documents
CREATE TABLE vehicle_documents (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id  UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    doc_type    TEXT NOT NULL,
    doc_number  TEXT,
    expiry_date DATE NOT NULL,
    file_path   TEXT
);

-- 18. fines
CREATE TABLE fines (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id        UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    fine_time         TIMESTAMPTZ NOT NULL,
    amount            NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
    reason            TEXT NOT NULL,
    matched_lesson_id UUID REFERENCES lessons(id) ON DELETE SET NULL,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 19. notifications
CREATE TABLE notifications (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type       TEXT NOT NULL,
    message    TEXT NOT NULL,
    channel    TEXT NOT NULL DEFAULT 'in_app',
    read_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 20. test_questions
CREATE TABLE test_questions (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question_text        TEXT NOT NULL,
    options              JSONB NOT NULL CHECK (jsonb_typeof(options) = 'array'),
    correct_option_index INT NOT NULL CHECK (correct_option_index >= 0),
    category             TEXT NOT NULL,
    image_url            TEXT
);

-- 21. test_attempts
CREATE TABLE test_attempts (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learner_id       UUID NOT NULL REFERENCES learner_profiles(user_id) ON DELETE CASCADE,
    score            INT NOT NULL CHECK (score >= 0),
    total_questions  INT NOT NULL CHECK (total_questions > 0),
    passed_readiness BOOLEAN NOT NULL DEFAULT FALSE,
    attempted_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT test_attempts_score_lte_total CHECK (score <= total_questions)
);

-- 22. audit_log
CREATE TABLE audit_log (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action        TEXT NOT NULL,
    entity_type   TEXT NOT NULL,
    entity_id     UUID,
    payload       JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================

-- GiST indexes for schedule lookups across all statuses
CREATE INDEX idx_lessons_instructor_slot ON lessons USING gist (instructor_id, slot);
CREATE INDEX idx_lessons_vehicle_slot    ON lessons USING gist (vehicle_id, slot);

-- Core lookup & FK indexes
CREATE INDEX idx_learner_profiles_progress_code ON learner_profiles (progress_code);
CREATE INDEX idx_users_full_name_phone          ON users (full_name, phone);
CREATE INDEX idx_user_roles_role_id             ON user_roles (role_id);
CREATE INDEX idx_lessons_learner_id             ON lessons (learner_id);
CREATE INDEX idx_lessons_enrollment_id          ON lessons (enrollment_id);
CREATE INDEX idx_enrollments_learner_id         ON enrollments (learner_id);
CREATE INDEX idx_payments_learner_id            ON payments (learner_id);
CREATE INDEX idx_payments_enrollment_id         ON payments (enrollment_id);
CREATE INDEX idx_payments_paid_at               ON payments (paid_at);
CREATE INDEX idx_documents_learner_id           ON documents (learner_id);
CREATE INDEX idx_invoices_learner_id            ON invoices (learner_id);
CREATE INDEX idx_lesson_notes_learner_id        ON lesson_notes (learner_id);
CREATE INDEX idx_vehicle_costs_vehicle_id       ON vehicle_costs (vehicle_id);
CREATE INDEX idx_vehicle_documents_vehicle_id   ON vehicle_documents (vehicle_id);
CREATE INDEX idx_vehicle_documents_expiry_date  ON vehicle_documents (expiry_date);
CREATE INDEX idx_fines_vehicle_id               ON fines (vehicle_id);
CREATE INDEX idx_leads_phone                    ON leads (phone);
CREATE INDEX idx_leads_active_followup          ON leads (follow_up_at) WHERE stage IN ('new', 'trial_booked');
CREATE INDEX idx_notifications_user_created     ON notifications (user_id, created_at DESC);
CREATE INDEX idx_audit_log_entity_created       ON audit_log (entity_type, entity_id, created_at DESC);
