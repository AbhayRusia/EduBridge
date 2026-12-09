# EduBridge Scholarship Database — Data-Entry & Verification Guide

This guide defines how scholarship records are sourced, normalized, verified, and refreshed in EduBridge's SQL database (`db/schema.sql`).

---

## 1. Authoritative Source Policy

- **Allowed as official sources (`is_official_source = 1`):**
  - National Scholarship Portal (`scholarships.gov.in`)
  - Central & State Government department portals (e.g., `aicte-india.org`, `online-inspire.gov.in`, `ugc.gov.in`, `mahadbt.maharashtra.gov.in`, `sje.rajasthan.gov.in`, `scholarship.up.gov.in`)
  - Official provider websites for foundations, companies, banks, universities, and trusts (e.g., `scholarships.reliancefoundation.org`, `ffe.org`)
  - Official scheme guidelines PDFs and application pages linked directly from those domains
- **Strict Exclusion:**
  - **Never** use Buddy4Study (`buddy4study.com`) as a data source or copy its descriptions. The database enforces a `CHECK` constraint rejecting Buddy4Study URLs on official source rows.
  - Aggregators or search engines may only be used to discover that a program exists (`source_type = 'discovery_only'`, `is_official_source = 0`), never as proof of eligibility, amount, or deadlines.

---

## 2. Verification & Status Lifecycle

Every scholarship in `scholarships.status` must be one of:
- `open`: Active application window verified against an official portal (`application_start_date` and `application_deadline_date` confirmed).
- `upcoming`: Official announcement exists for an upcoming cycle with verified start date in the future.
- `closed`: Verified deadline has passed; retained for historical reference and next-cycle refresh.
- `unverified`: Eligibility criteria, INR amount, OR active cycle dates cannot yet be confirmed from an official source.

**Recommendation Gate:**
- Records with `status = 'unverified'` or `status = 'closed'` are **excluded from confident eligibility recommendations** until a reviewer verifies the official portal and updates the record.

---

## 3. Data Normalization Rules

1. **Dates:** Always ISO-8601 `YYYY-MM-DD` (e.g., `2026-12-31`). Use `NULL` if a current-cycle date is not published on an official source—never guess or invent dates.
2. **Monetary Amounts:** Always normalize to numeric INR (`NUMERIC(12, 2)`), e.g., `₹4.5 LPA` → `450000.00`, `₹50,000/yr` → `50000.00`. For non-fixed tuition waivers or variable institutional slabs, leave `award_amount_min_inr` / `award_amount_max_inr` as `NULL` and explain the formula in `award_details_note`.
3. **Source Facts vs. Derived Scores:** Never store EduBridge fit scores, match percentages, or selection odds in the SQL source tables. Derived scores are computed dynamically at recommendation time.

---

## 4. Encoding `eligibility_rules`

Each scholarship supports multiple rows in `eligibility_rules`:
- **Machine-evaluable rules:** Set `rule_type`, `operator` (`eq`, `neq`, `gte`, `lte`, `in`, `not_in`, `contains_any`, `boolean_is`), and populate the matching typed column (`education_level`, `min_marks_percent`, `min_cgpa`, `max_family_income_inr`, `state_domicile`, `category`, `gender`) plus `value_text` / `value_numeric` / `value_json`.
- **Ambiguous or qualitative rules:** Never invent numeric approximations for rules like *"above 80th percentile in Class 12 board"*, *"CAP centralized admission"*, or *"max 2 girl children per family"*. Store them with `rule_type = 'qualitative_review'`, `operator = 'manual_review'`, `requires_human_review = 1`, and preserve the exact condition in `notes`.

---

## 5. Refresh Process for Deadlines & Criteria

1. Query records where `status = 'unverified'` or `next_refresh_due_date <= CURRENT_DATE` or `application_deadline_date < CURRENT_DATE`.
2. Open the linked `is_official_source = 1` URL(s) in `scholarship_sources`.
3. Confirm current-cycle `application_start_date`, `application_deadline_date`, INR amounts, and any revised rules.
4. Update `scholarships` (`status`, dates, `last_updated_at`, `next_refresh_due_date`) and record a fresh `checked_date` + `verification_notes` in `scholarship_sources`.

---

## 6. Portability (SQLite → PostgreSQL)

`db/schema.sql` and `db/seed_official.sql` use portable ANSI SQL (`TEXT`, `INTEGER`, `NUMERIC(12,2)`, `CHECK`, `FOREIGN KEY ... ON DELETE CASCADE`). To migrate to PostgreSQL later:
1. Run `psql "$DATABASE_URL" -f db/schema.sql`
2. Run `psql "$DATABASE_URL" -f db/seed_official.sql`
3. Replace the `node:sqlite` driver wrapper in `server/db/scholarshipDb.ts` with `pg` (`Pool`) using the exact same SQL queries (converting `?` placeholders to `$1, $2, ...`).
