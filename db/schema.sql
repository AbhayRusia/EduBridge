-- ============================================================================
-- EduBridge Scholarship Database Schema (Portable SQLite & PostgreSQL)
-- ============================================================================
-- Compatibility notes:
-- - Uses ANSI-standard types (TEXT, INTEGER, NUMERIC) and CHECK constraints.
-- - Avoids SQLite-only syntax (AUTOINCREMENT, GLOB, PRAGMA, WITHOUT ROWID)
--   and PostgreSQL-only syntax (SERIAL, TIMESTAMPTZ, JSONB, CREATE TYPE).
-- - Boolean flags use INTEGER (0/1) with CHECK (col IN (0, 1)) for identical
--   behavior across SQLite and PostgreSQL without driver type mismatches.
-- - Dates use ISO-8601 strings: YYYY-MM-DD (dates) and YYYY-MM-DDTHH:MM:SSZ.
-- - Monetary values are normalized to INR numeric fields (NUMERIC(12, 2)).
-- - Source facts in these 4 tables are strictly separated from EduBridge's
--   derived fit/selection scores, which are computed dynamically at query time.
-- ============================================================================

-- 1. Core scholarship records (official source facts only)
CREATE TABLE IF NOT EXISTS scholarships (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_type TEXT NOT NULL CHECK (
    provider_type IN (
      'central_government',
      'state_government',
      'statutory_body',
      'foundation_trust',
      'corporate_csr',
      'university_bank'
    )
  ),
  short_summary TEXT NOT NULL,
  award_amount_min_inr NUMERIC(12, 2) CHECK (
    award_amount_min_inr IS NULL OR award_amount_min_inr >= 0
  ),
  award_amount_max_inr NUMERIC(12, 2) CHECK (
    award_amount_max_inr IS NULL OR award_amount_max_inr >= 0
  ),
  award_frequency TEXT NOT NULL CHECK (
    award_frequency IN (
      'one_time',
      'annual',
      'semester',
      'monthly',
      'tuition_waiver',
      'unspecified'
    )
  ),
  award_details_note TEXT,
  application_start_date TEXT CHECK (
    application_start_date IS NULL OR application_start_date LIKE '____-__-__'
  ),
  application_deadline_date TEXT CHECK (
    application_deadline_date IS NULL OR application_deadline_date LIKE '____-__-__'
  ),
  application_url TEXT NOT NULL,
  geographic_scope TEXT NOT NULL CHECK (
    geographic_scope IN (
      'pan_india',
      'regional',
      'state_specific',
      'institution_specific'
    )
  ),
  scope_region TEXT NOT NULL,
  exclusivity_group TEXT NOT NULL DEFAULT 'independent' CHECK (
    exclusivity_group IN ('central_govt', 'state_govt', 'independent')
  ),
  status TEXT NOT NULL CHECK (
    status IN ('open', 'upcoming', 'closed', 'unverified')
  ),
  verification_notes TEXT,
  last_updated_at TEXT NOT NULL CHECK (
    last_updated_at LIKE '____-__-__T%'
  ),
  next_refresh_due_date TEXT CHECK (
    next_refresh_due_date IS NULL OR next_refresh_due_date LIKE '____-__-__'
  ),
  CHECK (
    award_amount_min_inr IS NULL
    OR award_amount_max_inr IS NULL
    OR award_amount_max_inr >= award_amount_min_inr
  ),
  CHECK (
    application_start_date IS NULL
    OR application_deadline_date IS NULL
    OR application_deadline_date >= application_start_date
  )
);

-- 2. Structured & qualitative eligibility rules (multiple rules per scholarship)
CREATE TABLE IF NOT EXISTS eligibility_rules (
  id TEXT PRIMARY KEY,
  scholarship_id TEXT NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  rule_group TEXT NOT NULL DEFAULT 'default',
  rule_type TEXT NOT NULL CHECK (
    rule_type IN (
      'education_level',
      'course_field',
      'study_year',
      'min_marks_percent',
      'min_cgpa',
      'max_family_income_inr',
      'state_domicile',
      'category',
      'gender',
      'pwd_status',
      'age_max',
      'institution_type',
      'entrance_exam',
      'other_condition',
      'qualitative_review'
    )
  ),
  operator TEXT NOT NULL CHECK (
    operator IN (
      'eq',
      'neq',
      'gte',
      'lte',
      'in',
      'not_in',
      'contains_any',
      'boolean_is',
      'manual_review'
    )
  ),
  -- Structured columns for direct SQL filtering & indexing
  education_level TEXT,
  course_field TEXT,
  study_year TEXT,
  min_marks_percent NUMERIC(5, 2) CHECK (
    min_marks_percent IS NULL OR (min_marks_percent >= 0 AND min_marks_percent <= 100)
  ),
  min_cgpa NUMERIC(4, 2) CHECK (
    min_cgpa IS NULL OR (min_cgpa >= 0 AND min_cgpa <= 10)
  ),
  max_family_income_inr NUMERIC(12, 2) CHECK (
    max_family_income_inr IS NULL OR max_family_income_inr >= 0
  ),
  state_domicile TEXT,
  category TEXT,
  gender TEXT,
  other_condition_key TEXT,
  -- Canonical rule payload for deterministic engine evaluation
  value_text TEXT,
  value_numeric NUMERIC(12, 2),
  value_json TEXT,
  is_mandatory INTEGER NOT NULL DEFAULT 1 CHECK (is_mandatory IN (0, 1)),
  requires_human_review INTEGER NOT NULL DEFAULT 0 CHECK (
    requires_human_review IN (0, 1)
  ),
  notes TEXT
);

-- 3. Source provenance & verification tracking
CREATE TABLE IF NOT EXISTS scholarship_sources (
  id TEXT PRIMARY KEY,
  scholarship_id TEXT NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  source_organization TEXT NOT NULL,
  source_url TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (
    source_type IN (
      'national_portal',
      'state_portal',
      'govt_department',
      'provider_website',
      'official_guidelines',
      'official_application_page',
      'discovery_only'
    )
  ),
  is_official_source INTEGER NOT NULL DEFAULT 0 CHECK (
    is_official_source IN (0, 1)
  ),
  checked_date TEXT NOT NULL CHECK (checked_date LIKE '____-__-__'),
  verification_status TEXT NOT NULL CHECK (
    verification_status IN ('verified', 'partially_verified', 'unverified', 'stale')
  ),
  verification_notes TEXT,
  -- Enforce official-source policy: aggregators / discovery-only sites can never be marked official
  CHECK (
    NOT (
      is_official_source = 1
      AND (
        LOWER(source_url) LIKE '%buddy4study%'
        OR source_type = 'discovery_only'
      )
    )
  )
);

-- 4. Required documents per scholarship
CREATE TABLE IF NOT EXISTS required_documents (
  id TEXT PRIMARY KEY,
  scholarship_id TEXT NOT NULL REFERENCES scholarships(id) ON DELETE CASCADE,
  document_name TEXT NOT NULL,
  document_category TEXT NOT NULL DEFAULT 'other' CHECK (
    document_category IN (
      'identity',
      'academic',
      'income',
      'category',
      'domicile',
      'disability',
      'banking',
      'institution',
      'entrance_admission',
      'other'
    )
  ),
  is_mandatory INTEGER NOT NULL DEFAULT 1 CHECK (is_mandatory IN (0, 1)),
  notes TEXT
);

-- ============================================================================
-- Indexes for common matching filters, deadline refreshes, and provenance joins
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_scholarships_status_deadline
  ON scholarships (status, application_deadline_date);

CREATE INDEX IF NOT EXISTS idx_scholarships_geo
  ON scholarships (geographic_scope, scope_region);

CREATE INDEX IF NOT EXISTS idx_scholarships_refresh_due
  ON scholarships (next_refresh_due_date, status);

CREATE INDEX IF NOT EXISTS idx_rules_scholarship_type
  ON eligibility_rules (scholarship_id, rule_type);

CREATE INDEX IF NOT EXISTS idx_rules_edu_level
  ON eligibility_rules (education_level);

CREATE INDEX IF NOT EXISTS idx_rules_income
  ON eligibility_rules (max_family_income_inr);

CREATE INDEX IF NOT EXISTS idx_rules_marks_cgpa
  ON eligibility_rules (min_marks_percent, min_cgpa);

CREATE INDEX IF NOT EXISTS idx_rules_state_cat_gender
  ON eligibility_rules (state_domicile, category, gender);

CREATE INDEX IF NOT EXISTS idx_sources_scholarship_official
  ON scholarship_sources (scholarship_id, is_official_source, checked_date);

CREATE INDEX IF NOT EXISTS idx_docs_scholarship
  ON required_documents (scholarship_id, is_mandatory);

-- ============================================================================
-- 5. Student Accounts, Sessions & Persistent Applications
-- ============================================================================
CREATE TABLE IF NOT EXISTS student_accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0, 1)),
  profile_json TEXT NOT NULL,
  gap_data_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_sessions (
  token_hash TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES student_accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_applications (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES student_accounts(id) ON DELETE CASCADE,
  scholarship_id TEXT NOT NULL,
  scholarship_name TEXT NOT NULL,
  provider TEXT NOT NULL,
  award_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
  award_label TEXT NOT NULL,
  tracking_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN (
      'Preparing application',
      'Ready to apply',
      'Opened official application page',
      'Status not confirmed',
      'Document Verification (Self-Reported)',
      'Under Review (Self-Reported)',
      'Interview Scheduled (Self-Reported)',
      'Decision Pending (Self-Reported)',
      'Awarded (Self-Reported)',
      'Not Selected (Self-Reported)'
    )
  ),
  pipeline_stage TEXT NOT NULL,
  active_round_number INTEGER NOT NULL DEFAULT 1,
  interview_window_label TEXT NOT NULL,
  next_renewal_date TEXT,
  mapped_payload_json TEXT NOT NULL,
  attached_docs_json TEXT NOT NULL,
  agent_logs_json TEXT NOT NULL,
  renewal_json TEXT,
  submitted_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (student_id, scholarship_id)
);

CREATE INDEX IF NOT EXISTS idx_student_sessions_student
  ON student_sessions (student_id, expires_at);

CREATE INDEX IF NOT EXISTS idx_student_apps_student
  ON student_applications (student_id, status);

