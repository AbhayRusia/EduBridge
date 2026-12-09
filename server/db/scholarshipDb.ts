import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  DbDocumentCategory,
  DbEligibilityRuleRow,
  DbRecommendationItem,
  DbRecommendationResponse,
  DbRequiredDocumentRow,
  DbRuleOperator,
  DbRuleType,
  DbScholarshipRecord,
  DbScholarshipRow,
  DbScholarshipSourceRow,
  DbScholarshipStatus,
  RuleEvaluationDetail,
  StudentQueryCriteria,
} from '../../src/types/scholarshipDb';
import { getScholarshipProcessConfig } from '../../src/core/applicationProcess';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function assertValidHttpUrl(rawUrl: string, fieldName: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid URL in ${fieldName}: ${rawUrl}`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Unsupported URL protocol in ${fieldName}: ${parsed.protocol}`);
  }
  return trimmed;
}

function assertNotBuddy4StudyOfficial(url: string, isOfficial: boolean, sourceType: string): void {
  if (isOfficial && (url.toLowerCase().includes('buddy4study') || sourceType === 'discovery_only')) {
    throw new Error(
      'Data policy violation: Buddy4Study or discovery-only links cannot be recorded as official sources.'
    );
  }
}

function assertIsoDateOrNull(value: string | null | undefined, fieldName: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (!ISO_DATE_RE.test(value)) {
    throw new Error(`${fieldName} must use ISO YYYY-MM-DD format (received "${value}").`);
  }
  return value;
}

export interface OpenDbOptions {
  dbPath?: string;
  seedIfEmpty?: boolean;
  schemaPath?: string;
  seedPath?: string;
}

export function openScholarshipDb(options: OpenDbOptions = {}): DatabaseSync {
  const dbPath = options.dbPath ?? path.resolve(process.cwd(), 'data', 'edubridge.db');
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  const schemaFile = options.schemaPath ?? path.resolve(process.cwd(), 'db', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaFile, 'utf8');
  db.exec(schemaSql);

  const shouldSeed = options.seedIfEmpty ?? true;
  if (shouldSeed) {
    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM scholarships').get() as { cnt: number };
    if (countRow.cnt === 0) {
      const seedFile = options.seedPath ?? path.resolve(process.cwd(), 'db', 'seed_official.sql');
      if (fs.existsSync(seedFile)) {
        const seedSql = fs.readFileSync(seedFile, 'utf8');
        db.exec(seedSql);
      }
    }
  }

  // Idempotent migration: update deprecated aicte-india.org domain to official aicte.gov.in portal
  db.prepare(
    `UPDATE scholarship_sources
     SET source_url = ?
     WHERE source_url LIKE '%aicte-india.org%'`
  ).run('https://www.aicte.gov.in/');

  db.prepare(
    `UPDATE scholarships
     SET application_url = ?
     WHERE application_url LIKE '%aicte-india.org%'`
  ).run('https://www.aicte.gov.in/');

  db.prepare(
    `UPDATE scholarships
     SET verification_notes = REPLACE(verification_notes, 'aicte-india.org', 'aicte.gov.in')
     WHERE verification_notes LIKE '%aicte-india.org%'`
  ).run();

  // Idempotent migration: upgrade legacy student_applications CHECK constraint & status names
  const appTableMeta = db
    .prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'student_applications'`)
    .get() as { sql?: string } | undefined;

  if (appTableMeta?.sql && !appTableMeta.sql.includes('Preparing application')) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN;');
    try {
      db.exec(`
        CREATE TABLE student_applications_new (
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
        INSERT INTO student_applications_new
        SELECT
          id,
          student_id,
          scholarship_id,
          scholarship_name,
          provider,
          award_amount_inr,
          award_label,
          '',
          CASE status
            WHEN 'Submitted' THEN 'Status not confirmed'
            WHEN 'Under Process' THEN 'Status not confirmed'
            WHEN 'Document Verification' THEN 'Document Verification (Self-Reported)'
            WHEN 'Under Review' THEN 'Under Review (Self-Reported)'
            WHEN 'Decision Pending' THEN 'Decision Pending (Self-Reported)'
            WHEN 'Interview Scheduled' THEN 'Interview Scheduled (Self-Reported)'
            WHEN 'Awarded' THEN 'Awarded (Self-Reported)'
            WHEN 'Rejected' THEN 'Not Selected (Self-Reported)'
            ELSE 'Status not confirmed'
          END,
          CASE status
            WHEN 'Submitted' THEN 'Status not confirmed'
            WHEN 'Under Process' THEN 'Status not confirmed'
            WHEN 'Document Verification' THEN 'Document Verification (Self-Reported)'
            WHEN 'Under Review' THEN 'Under Review (Self-Reported)'
            WHEN 'Decision Pending' THEN 'Decision Pending (Self-Reported)'
            WHEN 'Interview Scheduled' THEN 'Interview Scheduled (Self-Reported)'
            WHEN 'Awarded' THEN 'Awarded (Self-Reported)'
            WHEN 'Rejected' THEN 'Not Selected (Self-Reported)'
            ELSE 'Status not confirmed'
          END,
          active_round_number,
          interview_window_label,
          next_renewal_date,
          mapped_payload_json,
          attached_docs_json,
          agent_logs_json,
          renewal_json,
          submitted_at,
          updated_at
        FROM student_applications;
        DROP TABLE student_applications;
        ALTER TABLE student_applications_new RENAME TO student_applications;
        CREATE INDEX IF NOT EXISTS idx_student_apps_student ON student_applications (student_id, status);
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      db.exec('PRAGMA foreign_keys = ON;');
      throw err;
    }
    db.exec('PRAGMA foreign_keys = ON;');
  }

  // Idempotent sanitization: non-interview scholarships must never remain marked Interview Scheduled (Self-Reported)
  const scheduledRows = db
    .prepare(
      `SELECT id, scholarship_id FROM student_applications
       WHERE status IN ('Interview Scheduled', 'Interview Scheduled (Self-Reported)')`
    )
    .all() as Array<{ id: string; scholarship_id: string }>;

  if (scheduledRows.length > 0) {
    const fixStmt = db.prepare(
      `UPDATE student_applications
       SET status = 'Status not confirmed',
           pipeline_stage = 'Status not confirmed',
           interview_window_label = 'Status not confirmed — verify live status on official portal (no interview in scheme process)'
       WHERE id = ?`
    );
    for (const r of scheduledRows) {
      if (!getScholarshipProcessConfig(r.scholarship_id).hasInterview) {
        fixStmt.run(r.id);
      }
    }
  }

  return db;
}

function mapScholarshipRow(row: Record<string, unknown>): DbScholarshipRow {
  return {
    id: String(row.id),
    name: String(row.name),
    provider: String(row.provider),
    providerType: row.provider_type as DbScholarshipRow['providerType'],
    shortSummary: String(row.short_summary),
    awardAmountMinINR:
      row.award_amount_min_inr === null || row.award_amount_min_inr === undefined
        ? null
        : Number(row.award_amount_min_inr),
    awardAmountMaxINR:
      row.award_amount_max_inr === null || row.award_amount_max_inr === undefined
        ? null
        : Number(row.award_amount_max_inr),
    awardFrequency: row.award_frequency as DbScholarshipRow['awardFrequency'],
    awardDetailsNote: row.award_details_note ? String(row.award_details_note) : null,
    applicationStartDate: row.application_start_date ? String(row.application_start_date) : null,
    applicationDeadlineDate: row.application_deadline_date
      ? String(row.application_deadline_date)
      : null,
    applicationUrl: String(row.application_url),
    geographicScope: row.geographic_scope as DbScholarshipRow['geographicScope'],
    scopeRegion: String(row.scope_region),
    exclusivityGroup: row.exclusivity_group as DbScholarshipRow['exclusivityGroup'],
    status: row.status as DbScholarshipStatus,
    verificationNotes: row.verification_notes ? String(row.verification_notes) : null,
    lastUpdatedAt: String(row.last_updated_at),
    nextRefreshDueDate: row.next_refresh_due_date ? String(row.next_refresh_due_date) : null,
  };
}

function mapRuleRow(row: Record<string, unknown>): DbEligibilityRuleRow {
  return {
    id: String(row.id),
    scholarshipId: String(row.scholarship_id),
    ruleGroup: String(row.rule_group),
    ruleType: row.rule_type as DbRuleType,
    operator: row.operator as DbRuleOperator,
    educationLevel: row.education_level ? String(row.education_level) : null,
    courseField: row.course_field ? String(row.course_field) : null,
    studyYear: row.study_year ? String(row.study_year) : null,
    minMarksPercent:
      row.min_marks_percent === null || row.min_marks_percent === undefined
        ? null
        : Number(row.min_marks_percent),
    minCgpa: row.min_cgpa === null || row.min_cgpa === undefined ? null : Number(row.min_cgpa),
    maxFamilyIncomeINR:
      row.max_family_income_inr === null || row.max_family_income_inr === undefined
        ? null
        : Number(row.max_family_income_inr),
    stateDomicile: row.state_domicile ? String(row.state_domicile) : null,
    category: row.category ? String(row.category) : null,
    gender: row.gender ? String(row.gender) : null,
    otherConditionKey: row.other_condition_key ? String(row.other_condition_key) : null,
    valueText: row.value_text ? String(row.value_text) : null,
    valueNumeric:
      row.value_numeric === null || row.value_numeric === undefined
        ? null
        : Number(row.value_numeric),
    valueJson: row.value_json ? String(row.value_json) : null,
    isMandatory: Number(row.is_mandatory) === 1,
    requiresHumanReview: Number(row.requires_human_review) === 1,
    notes: row.notes ? String(row.notes) : null,
  };
}

function mapSourceRow(row: Record<string, unknown>): DbScholarshipSourceRow {
  return {
    id: String(row.id),
    scholarshipId: String(row.scholarship_id),
    sourceOrganization: String(row.source_organization),
    sourceUrl: String(row.source_url),
    sourceType: row.source_type as DbScholarshipSourceRow['sourceType'],
    isOfficialSource: Number(row.is_official_source) === 1,
    checkedDate: String(row.checked_date),
    verificationStatus: row.verification_status as DbScholarshipSourceRow['verificationStatus'],
    verificationNotes: row.verification_notes ? String(row.verification_notes) : null,
  };
}

function mapDocumentRow(row: Record<string, unknown>): DbRequiredDocumentRow {
  return {
    id: String(row.id),
    scholarshipId: String(row.scholarship_id),
    documentName: String(row.document_name),
    documentCategory: row.document_category as DbDocumentCategory,
    isMandatory: Number(row.is_mandatory) === 1,
    notes: row.notes ? String(row.notes) : null,
  };
}

export interface InsertScholarshipInput {
  scholarship: Omit<DbScholarshipRow, 'lastUpdatedAt'> & { lastUpdatedAt?: string };
  rules: Array<Omit<DbEligibilityRuleRow, 'scholarshipId'>>;
  sources: Array<Omit<DbScholarshipSourceRow, 'scholarshipId'>>;
  requiredDocuments: Array<Omit<DbRequiredDocumentRow, 'scholarshipId'>>;
}

export function insertScholarshipRecord(
  db: DatabaseSync,
  input: InsertScholarshipInput
): DbScholarshipRecord {
  const s = input.scholarship;
  if (!s.id || !s.name || !s.provider) {
    throw new Error('Scholarship id, name, and provider are required.');
  }
  const applicationUrl = assertValidHttpUrl(s.applicationUrl, 'applicationUrl');
  const startDate = assertIsoDateOrNull(s.applicationStartDate, 'applicationStartDate');
  const deadlineDate = assertIsoDateOrNull(s.applicationDeadlineDate, 'applicationDeadlineDate');
  const refreshDate = assertIsoDateOrNull(s.nextRefreshDueDate, 'nextRefreshDueDate');

  if (startDate && deadlineDate && deadlineDate < startDate) {
    throw new Error('applicationDeadlineDate cannot be earlier than applicationStartDate.');
  }
  if (
    s.awardAmountMinINR !== null &&
    s.awardAmountMinINR !== undefined &&
    s.awardAmountMinINR < 0
  ) {
    throw new Error('awardAmountMinINR must be >= 0.');
  }
  if (
    s.awardAmountMaxINR !== null &&
    s.awardAmountMaxINR !== undefined &&
    s.awardAmountMinINR !== null &&
    s.awardAmountMinINR !== undefined &&
    s.awardAmountMaxINR < s.awardAmountMinINR
  ) {
    throw new Error('awardAmountMaxINR must be >= awardAmountMinINR.');
  }

  for (const src of input.sources) {
    const srcUrl = assertValidHttpUrl(src.sourceUrl, 'sourceUrl');
    assertNotBuddy4StudyOfficial(srcUrl, src.isOfficialSource, src.sourceType);
    if (!ISO_DATE_RE.test(src.checkedDate)) {
      throw new Error(`checkedDate must be YYYY-MM-DD (received "${src.checkedDate}").`);
    }
  }

  const lastUpdatedAt = s.lastUpdatedAt || new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO scholarships (
        id, name, provider, provider_type, short_summary,
        award_amount_min_inr, award_amount_max_inr, award_frequency, award_details_note,
        application_start_date, application_deadline_date, application_url,
        geographic_scope, scope_region, exclusivity_group, status,
        verification_notes, last_updated_at, next_refresh_due_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      s.id,
      s.name,
      s.provider,
      s.providerType,
      s.shortSummary,
      s.awardAmountMinINR ?? null,
      s.awardAmountMaxINR ?? null,
      s.awardFrequency,
      s.awardDetailsNote ?? null,
      startDate,
      deadlineDate,
      applicationUrl,
      s.geographicScope,
      s.scopeRegion,
      s.exclusivityGroup,
      s.status,
      s.verificationNotes ?? null,
      lastUpdatedAt,
      refreshDate
    );

    const insertRuleStmt = db.prepare(
      `INSERT INTO eligibility_rules (
        id, scholarship_id, rule_group, rule_type, operator,
        education_level, course_field, study_year,
        min_marks_percent, min_cgpa, max_family_income_inr,
        state_domicile, category, gender, other_condition_key,
        value_text, value_numeric, value_json,
        is_mandatory, requires_human_review, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const rule of input.rules) {
      const eduLevel =
        rule.educationLevel ??
        (rule.ruleType === 'education_level' && rule.operator === 'eq' ? rule.valueText ?? null : null);
      const minMarks =
        rule.minMarksPercent ??
        (rule.ruleType === 'min_marks_percent' ? rule.valueNumeric ?? null : null);
      const minCgpa =
        rule.minCgpa ?? (rule.ruleType === 'min_cgpa' ? rule.valueNumeric ?? null : null);
      const maxIncome =
        rule.maxFamilyIncomeINR ??
        (rule.ruleType === 'max_family_income_inr' ? rule.valueNumeric ?? null : null);
      const stateDom =
        rule.stateDomicile ??
        (rule.ruleType === 'state_domicile' && rule.operator === 'eq' ? rule.valueText ?? null : null);
      const cat =
        rule.category ??
        (rule.ruleType === 'category' && rule.operator === 'eq' ? rule.valueText ?? null : null);
      const gen =
        rule.gender ??
        (rule.ruleType === 'gender' && rule.operator === 'eq' ? rule.valueText ?? null : null);

      insertRuleStmt.run(
        rule.id,
        s.id,
        rule.ruleGroup || 'default',
        rule.ruleType,
        rule.operator,
        eduLevel,
        rule.courseField ?? null,
        rule.studyYear ?? null,
        minMarks,
        minCgpa,
        maxIncome,
        stateDom,
        cat,
        gen,
        rule.otherConditionKey ?? null,
        rule.valueText ?? null,
        rule.valueNumeric ?? null,
        rule.valueJson ?? null,
        rule.isMandatory ? 1 : 0,
        rule.requiresHumanReview ? 1 : 0,
        rule.notes ?? null
      );
    }

    const insertSourceStmt = db.prepare(
      `INSERT INTO scholarship_sources (
        id, scholarship_id, source_organization, source_url,
        source_type, is_official_source, checked_date,
        verification_status, verification_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const src of input.sources) {
      insertSourceStmt.run(
        src.id,
        s.id,
        src.sourceOrganization,
        src.sourceUrl.trim(),
        src.sourceType,
        src.isOfficialSource ? 1 : 0,
        src.checkedDate,
        src.verificationStatus,
        src.verificationNotes ?? null
      );
    }

    const insertDocStmt = db.prepare(
      `INSERT INTO required_documents (
        id, scholarship_id, document_name, document_category, is_mandatory, notes
      ) VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const doc of input.requiredDocuments) {
      insertDocStmt.run(
        doc.id,
        s.id,
        doc.documentName,
        doc.documentCategory || 'other',
        doc.isMandatory ? 1 : 0,
        doc.notes ?? null
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const created = getScholarshipById(db, s.id);
  if (!created) {
    throw new Error(`Failed to reload inserted scholarship "${s.id}".`);
  }
  return created;
}

function hydrateScholarships(
  db: DatabaseSync,
  scholarshipRows: Array<Record<string, unknown>>
): DbScholarshipRecord[] {
  if (scholarshipRows.length === 0) return [];
  const ids = scholarshipRows.map((r) => String(r.id));
  const placeholders = ids.map(() => '?').join(',');

  const ruleRows = db
    .prepare(`SELECT * FROM eligibility_rules WHERE scholarship_id IN (${placeholders}) ORDER BY id`)
    .all(...ids) as Array<Record<string, unknown>>;
  const sourceRows = db
    .prepare(
      `SELECT * FROM scholarship_sources WHERE scholarship_id IN (${placeholders}) ORDER BY is_official_source DESC, checked_date DESC`
    )
    .all(...ids) as Array<Record<string, unknown>>;
  const docRows = db
    .prepare(
      `SELECT * FROM required_documents WHERE scholarship_id IN (${placeholders}) ORDER BY is_mandatory DESC, id`
    )
    .all(...ids) as Array<Record<string, unknown>>;

  const rulesBySch = new Map<string, DbEligibilityRuleRow[]>();
  for (const r of ruleRows) {
    const mapped = mapRuleRow(r);
    const list = rulesBySch.get(mapped.scholarshipId) ?? [];
    list.push(mapped);
    rulesBySch.set(mapped.scholarshipId, list);
  }

  const sourcesBySch = new Map<string, DbScholarshipSourceRow[]>();
  for (const r of sourceRows) {
    const mapped = mapSourceRow(r);
    const list = sourcesBySch.get(mapped.scholarshipId) ?? [];
    list.push(mapped);
    sourcesBySch.set(mapped.scholarshipId, list);
  }

  const docsBySch = new Map<string, DbRequiredDocumentRow[]>();
  for (const r of docRows) {
    const mapped = mapDocumentRow(r);
    const list = docsBySch.get(mapped.scholarshipId) ?? [];
    list.push(mapped);
    docsBySch.set(mapped.scholarshipId, list);
  }

  return scholarshipRows.map((raw) => {
    const sch = mapScholarshipRow(raw);
    return {
      scholarship: sch,
      rules: rulesBySch.get(sch.id) ?? [],
      sources: sourcesBySch.get(sch.id) ?? [],
      requiredDocuments: docsBySch.get(sch.id) ?? [],
    };
  });
}

export function getScholarshipById(db: DatabaseSync, id: string): DbScholarshipRecord | null {
  const rows = db
    .prepare('SELECT * FROM scholarships WHERE id = ?')
    .all(id) as Array<Record<string, unknown>>;
  if (rows.length === 0) return null;
  return hydrateScholarships(db, rows)[0];
}

export interface ListScholarshipsFilter {
  status?: DbScholarshipStatus;
  providerType?: DbScholarshipRow['providerType'];
  geographicScope?: DbScholarshipRow['geographicScope'];
  search?: string;
}

export function listScholarships(
  db: DatabaseSync,
  filter: ListScholarshipsFilter = {}
): DbScholarshipRecord[] {
  const whereClauses: string[] = [];
  const params: Array<string | number> = [];

  if (filter.status) {
    whereClauses.push('status = ?');
    params.push(filter.status);
  }
  if (filter.providerType) {
    whereClauses.push('provider_type = ?');
    params.push(filter.providerType);
  }
  if (filter.geographicScope) {
    whereClauses.push('geographic_scope = ?');
    params.push(filter.geographicScope);
  }
  if (filter.search && filter.search.trim()) {
    const term = `%${filter.search.trim().toLowerCase()}%`;
    whereClauses.push('(LOWER(name) LIKE ? OR LOWER(provider) LIKE ? OR LOWER(short_summary) LIKE ?)');
    params.push(term, term, term);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT * FROM scholarships ${whereSql} ORDER BY CASE status WHEN 'open' THEN 1 WHEN 'upcoming' THEN 2 WHEN 'unverified' THEN 3 ELSE 4 END, application_deadline_date ASC, name ASC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  return hydrateScholarships(db, rows);
}

export function listRecordsNeedingRefresh(
  db: DatabaseSync,
  asOfDate = new Date().toISOString().slice(0, 10)
): DbScholarshipRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM scholarships
       WHERE status = 'unverified'
          OR (next_refresh_due_date IS NOT NULL AND next_refresh_due_date <= ?)
          OR (application_deadline_date IS NOT NULL AND application_deadline_date < ? AND status IN ('open', 'upcoming'))
       ORDER BY status DESC, next_refresh_due_date ASC`
    )
    .all(asOfDate, asOfDate) as Array<Record<string, unknown>>;

  return hydrateScholarships(db, rows);
}

export interface RefreshScholarshipInput {
  status: DbScholarshipStatus;
  applicationStartDate?: string | null;
  applicationDeadlineDate?: string | null;
  nextRefreshDueDate?: string | null;
  verificationNotes?: string | null;
  sourceOrganization?: string;
  sourceUrl?: string;
  checkedDate?: string;
}

export function refreshScholarshipVerification(
  db: DatabaseSync,
  scholarshipId: string,
  patch: RefreshScholarshipInput
): DbScholarshipRecord {
  const existing = getScholarshipById(db, scholarshipId);
  if (!existing) {
    throw new Error(`Scholarship "${scholarshipId}" not found.`);
  }

  const startDate =
    patch.applicationStartDate !== undefined
      ? assertIsoDateOrNull(patch.applicationStartDate, 'applicationStartDate')
      : existing.scholarship.applicationStartDate;
  const deadlineDate =
    patch.applicationDeadlineDate !== undefined
      ? assertIsoDateOrNull(patch.applicationDeadlineDate, 'applicationDeadlineDate')
      : existing.scholarship.applicationDeadlineDate;
  const refreshDate =
    patch.nextRefreshDueDate !== undefined
      ? assertIsoDateOrNull(patch.nextRefreshDueDate, 'nextRefreshDueDate')
      : existing.scholarship.nextRefreshDueDate;

  if (startDate && deadlineDate && deadlineDate < startDate) {
    throw new Error('applicationDeadlineDate cannot be earlier than applicationStartDate.');
  }
  if (patch.status === 'open' && !deadlineDate) {
    throw new Error('Cannot mark scholarship as "open" without a verified applicationDeadlineDate.');
  }

  const checkedDate = patch.checkedDate ?? new Date().toISOString().slice(0, 10);
  if (!ISO_DATE_RE.test(checkedDate)) {
    throw new Error('checkedDate must be YYYY-MM-DD.');
  }

  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

  db.exec('BEGIN');
  try {
    db.prepare(
      `UPDATE scholarships
       SET status = ?,
           application_start_date = ?,
           application_deadline_date = ?,
           next_refresh_due_date = ?,
           verification_notes = ?,
           last_updated_at = ?
       WHERE id = ?`
    ).run(
      patch.status,
      startDate,
      deadlineDate,
      refreshDate,
      patch.verificationNotes ?? existing.scholarship.verificationNotes,
      nowIso,
      scholarshipId
    );

    if (patch.sourceUrl) {
      const validUrl = assertValidHttpUrl(patch.sourceUrl, 'sourceUrl');
      assertNotBuddy4StudyOfficial(validUrl, true, 'official_application_page');
      const sourceId = `src-${scholarshipId}-refresh-${Date.now()}`;
      db.prepare(
        `INSERT INTO scholarship_sources (
          id, scholarship_id, source_organization, source_url,
          source_type, is_official_source, checked_date,
          verification_status, verification_notes
        ) VALUES (?, ?, ?, ?, 'official_application_page', 1, ?, ?, ?)`
      ).run(
        sourceId,
        scholarshipId,
        patch.sourceOrganization || existing.scholarship.provider,
        validUrl,
        checkedDate,
        patch.status === 'unverified' ? 'unverified' : 'verified',
        patch.verificationNotes ?? 'Refreshed deadline & eligibility status from official portal.'
      );
    } else if (existing.sources.length > 0) {
      db.prepare(
        `UPDATE scholarship_sources
         SET checked_date = ?,
             verification_status = ?,
             verification_notes = COALESCE(?, verification_notes)
         WHERE id = ?`
      ).run(
        checkedDate,
        patch.status === 'unverified' ? 'unverified' : 'verified',
        patch.verificationNotes ?? null,
        existing.sources[0].id
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getScholarshipById(db, scholarshipId)!;
}

function parseRuleSetValues(rule: DbEligibilityRuleRow): string[] {
  if (rule.valueJson) {
    try {
      const parsed = JSON.parse(rule.valueJson);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v));
      }
    } catch {
      // Fallback below
    }
  }
  if (rule.valueText) {
    return rule.valueText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function evaluateSingleRule(
  rule: DbEligibilityRuleRow,
  criteria: StudentQueryCriteria
): RuleEvaluationDetail {
  if (rule.operator === 'manual_review' || rule.ruleType === 'qualitative_review') {
    return {
      ruleId: rule.id,
      ruleType: rule.ruleType,
      operator: rule.operator,
      expectedSummary: rule.valueText || rule.notes || 'Manual eligibility verification required',
      outcome: 'manual_review',
      detail: rule.notes || rule.valueText || 'Qualitative condition requires student/reviewer confirmation.',
      requiresHumanReview: true,
      notes: rule.notes,
    };
  }

  const compareSet = parseRuleSetValues(rule);
  const lowerSet = compareSet.map((s) => s.toLowerCase());

  const evalDiscrete = (
    studentValue: string | undefined,
    label: string,
    fallbackSingle?: string | null
  ): RuleEvaluationDetail => {
    const allowed = compareSet.length > 0 ? compareSet : fallbackSingle ? [fallbackSingle] : [];
    const allowedLower = allowed.map((s) => s.toLowerCase());
    const expectedSummary = allowed.join(' / ') || rule.valueText || label;

    if (!studentValue || !studentValue.trim()) {
      return {
        ruleId: rule.id,
        ruleType: rule.ruleType,
        operator: rule.operator,
        expectedSummary,
        outcome: 'missing_student_input',
        detail: `${label} not provided by student; cannot infer match (requires: ${expectedSummary}).`,
        requiresHumanReview: rule.requiresHumanReview,
        notes: rule.notes,
      };
    }

    const norm = studentValue.trim().toLowerCase();
    let passed = false;
    if (rule.operator === 'eq') {
      passed = allowedLower.includes(norm);
    } else if (rule.operator === 'neq') {
      passed = !allowedLower.includes(norm);
    } else if (rule.operator === 'in') {
      passed = allowedLower.includes(norm);
    } else if (rule.operator === 'not_in') {
      passed = !allowedLower.includes(norm);
    } else if (rule.operator === 'contains_any') {
      passed = allowedLower.some((token) => norm.includes(token) || token.includes(norm));
    }

    return {
      ruleId: rule.id,
      ruleType: rule.ruleType,
      operator: rule.operator,
      expectedSummary,
      outcome: passed ? 'pass' : 'fail',
      detail: passed
        ? `${label} "${studentValue}" satisfies (${expectedSummary}).`
        : `${label} "${studentValue}" does not satisfy (${expectedSummary}).`,
      requiresHumanReview: rule.requiresHumanReview,
      notes: rule.notes,
    };
  };

  switch (rule.ruleType) {
    case 'education_level':
      return evalDiscrete(criteria.educationLevel, 'Education level', rule.educationLevel);
    case 'course_field':
      return evalDiscrete(criteria.courseField, 'Course/field', rule.courseField);
    case 'study_year':
      return evalDiscrete(criteria.studyYear, 'Study year', rule.studyYear);
    case 'state_domicile':
      return evalDiscrete(criteria.domicileState, 'Domicile state', rule.stateDomicile);
    case 'category':
      return evalDiscrete(criteria.category, 'Social category', rule.category);
    case 'gender':
      return evalDiscrete(criteria.gender, 'Gender', rule.gender);
    case 'institution_type':
      return evalDiscrete(criteria.institutionType, 'Institution type', null);
    case 'min_marks_percent': {
      const minPct = rule.minMarksPercent ?? rule.valueNumeric ?? 0;
      const expected = `>= ${minPct}%`;
      if (criteria.marksPercent === undefined) {
        return {
          ruleId: rule.id,
          ruleType: rule.ruleType,
          operator: rule.operator,
          expectedSummary: expected,
          outcome: 'missing_student_input',
          detail: `Marks (%) not provided; cannot verify minimum ${minPct}% requirement.`,
          requiresHumanReview: rule.requiresHumanReview,
          notes: rule.notes,
        };
      }
      const passed = criteria.marksPercent >= minPct;
      return {
        ruleId: rule.id,
        ruleType: rule.ruleType,
        operator: rule.operator,
        expectedSummary: expected,
        outcome: passed ? 'pass' : 'fail',
        detail: passed
          ? `${criteria.marksPercent}% meets minimum ${minPct}%.`
          : `${criteria.marksPercent}% is below minimum ${minPct}%.`,
        requiresHumanReview: rule.requiresHumanReview,
        notes: rule.notes,
      };
    }
    case 'min_cgpa': {
      const minCgpa = rule.minCgpa ?? rule.valueNumeric ?? 0;
      const expected = `>= ${minCgpa} CGPA`;
      if (criteria.cgpa === undefined) {
        return {
          ruleId: rule.id,
          ruleType: rule.ruleType,
          operator: rule.operator,
          expectedSummary: expected,
          outcome: 'missing_student_input',
          detail: `CGPA not provided; cannot verify minimum ${minCgpa} CGPA requirement.`,
          requiresHumanReview: rule.requiresHumanReview,
          notes: rule.notes,
        };
      }
      const passed = criteria.cgpa >= minCgpa;
      return {
        ruleId: rule.id,
        ruleType: rule.ruleType,
        operator: rule.operator,
        expectedSummary: expected,
        outcome: passed ? 'pass' : 'fail',
        detail: passed
          ? `${criteria.cgpa} CGPA meets minimum ${minCgpa}.`
          : `${criteria.cgpa} CGPA is below minimum ${minCgpa}.`,
        requiresHumanReview: rule.requiresHumanReview,
        notes: rule.notes,
      };
    }
    case 'max_family_income_inr': {
      const maxInr = rule.maxFamilyIncomeINR ?? rule.valueNumeric ?? 0;
      const expected = `<= INR ${maxInr.toLocaleString('en-IN')}`;
      if (criteria.annualFamilyIncomeINR === undefined) {
        return {
          ruleId: rule.id,
          ruleType: rule.ruleType,
          operator: rule.operator,
          expectedSummary: expected,
          outcome: 'missing_student_input',
          detail: `Annual family income not provided; cannot verify ${expected} ceiling.`,
          requiresHumanReview: rule.requiresHumanReview,
          notes: rule.notes,
        };
      }
      const passed = criteria.annualFamilyIncomeINR <= maxInr;
      return {
        ruleId: rule.id,
        ruleType: rule.ruleType,
        operator: rule.operator,
        expectedSummary: expected,
        outcome: passed ? 'pass' : 'fail',
        detail: passed
          ? `INR ${criteria.annualFamilyIncomeINR.toLocaleString('en-IN')} is within ${expected}.`
          : `INR ${criteria.annualFamilyIncomeINR.toLocaleString('en-IN')} exceeds ${expected}.`,
        requiresHumanReview: rule.requiresHumanReview,
        notes: rule.notes,
      };
    }
    case 'pwd_status': {
      const expectedBool = rule.valueNumeric === 1 || rule.valueText === 'true';
      if (criteria.pwdStatus === undefined) {
        return {
          ruleId: rule.id,
          ruleType: rule.ruleType,
          operator: rule.operator,
          expectedSummary: `PwD status = ${expectedBool}`,
          outcome: 'missing_student_input',
          detail: 'PwD status not provided by student.',
          requiresHumanReview: rule.requiresHumanReview,
          notes: rule.notes,
        };
      }
      const passed = criteria.pwdStatus === expectedBool;
      return {
        ruleId: rule.id,
        ruleType: rule.ruleType,
        operator: rule.operator,
        expectedSummary: `PwD status = ${expectedBool}`,
        outcome: passed ? 'pass' : 'fail',
        detail: passed ? 'PwD requirement satisfied.' : 'Does not meet PwD requirement.',
        requiresHumanReview: rule.requiresHumanReview,
        notes: rule.notes,
      };
    }
    case 'age_max': {
      const maxAge = rule.valueNumeric ?? 0;
      if (criteria.age === undefined) {
        return {
          ruleId: rule.id,
          ruleType: rule.ruleType,
          operator: rule.operator,
          expectedSummary: `Age <= ${maxAge}`,
          outcome: 'missing_student_input',
          detail: `Age not provided; cannot verify maximum age ${maxAge}.`,
          requiresHumanReview: rule.requiresHumanReview,
          notes: rule.notes,
        };
      }
      const passed = criteria.age <= maxAge;
      return {
        ruleId: rule.id,
        ruleType: rule.ruleType,
        operator: rule.operator,
        expectedSummary: `Age <= ${maxAge}`,
        outcome: passed ? 'pass' : 'fail',
        detail: passed ? `Age ${criteria.age} <= ${maxAge}.` : `Age ${criteria.age} exceeds ${maxAge}.`,
        requiresHumanReview: rule.requiresHumanReview,
        notes: rule.notes,
      };
    }
    default:
      return {
        ruleId: rule.id,
        ruleType: rule.ruleType,
        operator: rule.operator,
        expectedSummary: lowerSet.join(', ') || rule.valueText || rule.otherConditionKey || 'Condition',
        outcome: 'manual_review',
        detail: rule.notes || rule.valueText || 'Requires manual review.',
        requiresHumanReview: true,
        notes: rule.notes,
      };
  }
}

export interface RecommendOptions {
  includeUpcoming?: boolean;
}

export function recommendScholarshipsForStudent(
  db: DatabaseSync,
  criteria: StudentQueryCriteria,
  options: RecommendOptions = {}
): DbRecommendationResponse {
  // Count excluded statuses so callers know unverified/closed records are intentionally withheld
  const countRows = db
    .prepare('SELECT status, COUNT(*) AS cnt FROM scholarships GROUP BY status')
    .all() as Array<{ status: DbScholarshipStatus; cnt: number }>;

  const excludedCounts = { unverified: 0, closed: 0, upcoming: 0 };
  for (const r of countRows) {
    if (r.status === 'unverified') excludedCounts.unverified = r.cnt;
    if (r.status === 'closed') excludedCounts.closed = r.cnt;
    if (r.status === 'upcoming' && !options.includeUpcoming) excludedCounts.upcoming = r.cnt;
  }

  // Strictly exclude 'unverified' and 'closed' from confident eligibility recommendations
  const allowedStatuses = options.includeUpcoming ? ['open', 'upcoming'] : ['open'];
  const statusPlaceholders = allowedStatuses.map(() => '?').join(',');

  // SQL pre-filter using indexed columns where values are provided (keeps SQL fast while never inferring missing fields)
  const whereClauses: string[] = [`s.status IN (${statusPlaceholders})`];
  const params: Array<string | number> = [...allowedStatuses];

  if (criteria.annualFamilyIncomeINR !== undefined) {
    whereClauses.push(
      `NOT EXISTS (
        SELECT 1 FROM eligibility_rules r_inc
        WHERE r_inc.scholarship_id = s.id
          AND r_inc.is_mandatory = 1
          AND r_inc.rule_type = 'max_family_income_inr'
          AND r_inc.max_family_income_inr IS NOT NULL
          AND r_inc.max_family_income_inr < ?
      )`
    );
    params.push(criteria.annualFamilyIncomeINR);
  }

  const candidateRows = db
    .prepare(
      `SELECT s.* FROM scholarships s
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY s.application_deadline_date ASC, s.name ASC`
    )
    .all(...params) as Array<Record<string, unknown>>;

  const candidates = hydrateScholarships(db, candidateRows);

  // Also include income-filtered-out verified open/upcoming items in ineligibleOrIncomplete for transparency
  const allOpenRows = db
    .prepare(`SELECT * FROM scholarships WHERE status IN (${statusPlaceholders})`)
    .all(...allowedStatuses) as Array<Record<string, unknown>>;
  const allVerifiedActive = hydrateScholarships(db, allOpenRows);
  const candidateIds = new Set(candidates.map((c) => c.scholarship.id));
  const fullPool = [
    ...candidates,
    ...allVerifiedActive.filter((c) => !candidateIds.has(c.scholarship.id)),
  ];

  const recommendations: DbRecommendationItem[] = [];
  const ineligibleOrIncomplete: DbRecommendationItem[] = [];

  const verificationPrompt =
    'Verify current eligibility, award amount, and cycle deadline on the linked official source page before applying. Meeting listed criteria does not guarantee selection.';

  for (const record of fullPool) {
    // Defense-in-depth: never recommend a record lacking an official source row
    const officialSources = record.sources.filter((src) => src.isOfficialSource);
    if (officialSources.length === 0 || record.scholarship.status === 'unverified') {
      continue;
    }

    const evaluations = record.rules.map((r) => evaluateSingleRule(r, criteria));
    const hasMandatoryFail = evaluations.some(
      (ev, idx) => record.rules[idx].isMandatory && ev.outcome === 'fail'
    );
    const hasMissingInput = evaluations.some(
      (ev, idx) => record.rules[idx].isMandatory && ev.outcome === 'missing_student_input'
    );
    const hasManualChecks = evaluations.some((ev) => ev.requiresHumanReview || ev.outcome === 'manual_review');

    const humanReviewNotes = evaluations
      .filter((ev) => ev.requiresHumanReview || ev.outcome === 'manual_review')
      .map((ev) => ev.notes || ev.detail);

    const passedCount = evaluations.filter((ev) => ev.outcome === 'pass').length;
    const totalMachineRules = evaluations.filter((ev) => ev.outcome !== 'manual_review').length;
    const derivedFitScore = hasMandatoryFail
      ? 0
      : totalMachineRules === 0
        ? 50
        : Math.round((passedCount / totalMachineRules) * 100);

    const matchStatus: DbRecommendationItem['derivedAssessment']['matchStatus'] = hasMandatoryFail
      ? 'ineligible'
      : hasMissingInput
        ? 'missing_student_input'
        : hasManualChecks
          ? 'eligible_with_manual_checks'
          : 'eligible';

    const item: DbRecommendationItem = {
      sourceRecord: record,
      derivedAssessment: {
        eligibleForConfidentRecommendation: !hasMandatoryFail && !hasMissingInput,
        matchStatus,
        derivedFitScore,
        criteriaEvaluated: evaluations,
        humanReviewNotes,
        officialSources: officialSources.map((src) => ({
          organization: src.sourceOrganization,
          url: src.sourceUrl,
          checkedDate: src.checkedDate,
          verificationStatus: src.verificationStatus,
        })),
        verificationPrompt,
      },
    };

    if (item.derivedAssessment.eligibleForConfidentRecommendation) {
      recommendations.push(item);
    } else {
      ineligibleOrIncomplete.push(item);
    }
  }

  recommendations.sort(
    (a, b) => b.derivedAssessment.derivedFitScore - a.derivedAssessment.derivedFitScore
  );

  return {
    recommendations,
    ineligibleOrIncomplete,
    excludedCounts,
    disclaimer:
      'Unverified and closed scholarships are excluded from confident recommendations. Derived fit scores are computed dynamically and kept separate from official source facts.',
  };
}
