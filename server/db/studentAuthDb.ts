import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  CollectedGapData,
  DashboardApplicationStatus,
  RenewalRecord,
  StudentAccountSession,
  StudentApplicationRecord,
  StudentProfile,
} from '../../src/types/edubridge';
import { SAMPLE_PROFILES } from '../../src/data/sampleProfiles';
import { createInitialGapData } from '../../src/core/gapEngine';
import { createInitialRenewalRecord } from '../../src/core/renewalEngine';
import { isValidEmail, sanitizeText } from '../../src/core/sanitizer';
import { getScholarshipById } from './scholarshipDb';
import { dbRecordToScholarship } from '../../src/core/dbCatalogAdapter';
import {
  getScholarshipProcessConfig,
  mapLegacyStatus,
  normalizeStoredApplicationRecord,
  validateStatusTransition,
} from '../../src/core/applicationProcess';

function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function issueSession(db: DatabaseSync, studentId: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const created = nowIso();
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z');
  db.prepare(
    `INSERT INTO student_sessions (token_hash, student_id, created_at, expires_at)
     VALUES (?, ?, ?, ?)`
  ).run(tokenHash, studentId, created, expires);
  return rawToken;
}

function mapStudentRow(row: Record<string, unknown>): StudentAccountSession['student'] {
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    isDemo: Number(row.is_demo) === 1,
    profile: JSON.parse(String(row.profile_json)) as StudentProfile,
    gapData: JSON.parse(String(row.gap_data_json)) as CollectedGapData,
  };
}

function mapApplicationRow(row: Record<string, unknown>): StudentApplicationRecord {
  const mapped: StudentApplicationRecord = {
    id: String(row.id),
    scholarshipId: String(row.scholarship_id),
    scholarshipName: String(row.scholarship_name),
    provider: String(row.provider),
    awardAmountINR: Number(row.award_amount_inr),
    awardLabel: String(row.award_label),
    trackingId: String(row.tracking_id),
    status: row.status as DashboardApplicationStatus,
    pipelineStage: row.pipeline_stage as StudentApplicationRecord['pipelineStage'],
    activeRoundNumber: Number(row.active_round_number),
    interviewWindowLabel: String(row.interview_window_label),
    nextRenewalDate: row.next_renewal_date ? String(row.next_renewal_date) : null,
    mappedPayload: JSON.parse(String(row.mapped_payload_json)) as Record<string, string>,
    attachedDocs: JSON.parse(String(row.attached_docs_json)) as StudentApplicationRecord['attachedDocs'],
    agentLogs: JSON.parse(String(row.agent_logs_json)) as StudentApplicationRecord['agentLogs'],
    renewal: row.renewal_json ? (JSON.parse(String(row.renewal_json)) as RenewalRecord) : null,
    submittedAt: String(row.submitted_at),
    updatedAt: String(row.updated_at),
  };
  return normalizeStoredApplicationRecord(mapped);
}

export function registerStudentAccount(
  db: DatabaseSync,
  input: {
    email: string;
    password: string;
    profile: StudentProfile;
    gapData?: CollectedGapData;
  }
): StudentAccountSession {
  const email = sanitizeText(input.email, 160).toLowerCase();
  if (!isValidEmail(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (typeof input.password !== 'string' || input.password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const fullName = sanitizeText(input.profile?.fullName || '', 120);
  if (!fullName) {
    throw new Error('Student full name is required.');
  }

  const existing = db
    .prepare('SELECT id FROM student_accounts WHERE LOWER(email) = ?')
    .get(email) as { id: string } | undefined;
  if (existing) {
    throw new Error('An account with this email already exists. Please use Student Login.');
  }

  const studentId = `stu-${crypto.randomUUID()}`;
  const cleanProfile: StudentProfile = { ...input.profile, email, fullName };
  const gapData = input.gapData ?? createInitialGapData(cleanProfile);
  const ts = nowIso();
  const pwHash = hashPassword(input.password);

  db.prepare(
    `INSERT INTO student_accounts (
      id, email, password_hash, full_name, is_demo, profile_json, gap_data_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)`
  ).run(
    studentId,
    email,
    pwHash,
    fullName,
    JSON.stringify(cleanProfile),
    JSON.stringify(gapData),
    ts,
    ts
  );

  const token = issueSession(db, studentId);
  return {
    token,
    student: {
      id: studentId,
      email,
      fullName,
      isDemo: false,
      profile: cleanProfile,
      gapData,
    },
  };
}

export function loginStudentAccount(
  db: DatabaseSync,
  emailInput: string,
  passwordInput: string
): StudentAccountSession {
  const email = sanitizeText(emailInput, 160).toLowerCase();
  if (!isValidEmail(email) || typeof passwordInput !== 'string' || !passwordInput) {
    throw new Error('Valid email and password are required.');
  }

  const row = db
    .prepare('SELECT * FROM student_accounts WHERE LOWER(email) = ?')
    .get(email) as Record<string, unknown> | undefined;

  if (!row || !verifyPassword(passwordInput, String(row.password_hash))) {
    throw new Error('Invalid email or password.');
  }

  const student = mapStudentRow(row);
  const token = issueSession(db, student.id);
  return { token, student };
}

function buildDemoGapData(profile: StudentProfile): CollectedGapData {
  const base = createInitialGapData(profile);
  return {
    ...base,
    banking: {
      accountHolderName: profile.fullName,
      accountNumber: '384920194412',
      ifscCode: 'SBIN0004192',
      bankName: 'State Bank of India',
    },
    fees: {
      annualTuitionFeeINR: '92000',
      hostelFeeINR: '36000',
      existingAidINR: '0',
    },
    institution: {
      aisheCode: 'C-14209',
      nodalOfficerEmail: 'nodal@college.edu.in',
      enrollmentNumber: '2026EDU1042',
    },
  };
}

function seedDemoApplicationsForStudent(
  db: DatabaseSync,
  studentId: string,
  profile: StudentProfile,
  gapData: CollectedGapData
): void {
  const existingCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM student_applications WHERE student_id = ?')
    .get(studentId) as { cnt: number };
  if (existingCount.cnt > 0) return;

  const isFemale = profile.gender === 'Female';
  const awardedSchId = isFemale ? 'aicte-pragati-degree' : 'nsp-post-matric-obc-ebc-dnt';
  const entries: Array<{
    scholarshipId: string;
    fallbackName: string;
    fallbackProvider: string;
    fallbackAmount: number;
    fallbackLabel: string;
    status: DashboardApplicationStatus;
    pipelineStage: StudentApplicationRecord['pipelineStage'];
    round: number;
    windowLabel: string;
    nextRenewalDate: string | null;
    logDetail: string;
  }> = [
    {
      scholarshipId: 'nsp-pm-usp-csscus',
      fallbackName: 'PM-USP Central Sector Scheme of Scholarship for College and University Students',
      fallbackProvider: 'Department of Higher Education, Ministry of Education',
      fallbackAmount: 20000,
      fallbackLabel: '₹12,000–₹20,000 / year',
      status: 'Document Verification (Self-Reported)',
      pipelineStage: 'Document Verification (Self-Reported)',
      round: 1,
      windowLabel: 'Self-reported stage: Institute Nodal & Document Verification (No Interview)',
      nextRenewalDate: null,
      logDetail: 'Demo student self-reported Document Verification on NSP (no interview in scheme process).',
    },
    {
      scholarshipId: 'ffe-professional-ug',
      fallbackName: 'Foundation for Excellence (FFE) Scholarship for Professional Degree Courses',
      fallbackProvider: 'Foundation for Excellence (FFE)',
      fallbackAmount: 50000,
      fallbackLabel: '₹50,000 / year',
      status: 'Interview Scheduled (Self-Reported)',
      pipelineStage: 'Interview Scheduled (Self-Reported)',
      round: 1,
      windowLabel: 'Self-reported stage: FFE Facilitator Verification & Selection Interview',
      nextRenewalDate: null,
      logDetail: 'Demo student self-reported interview shortlisting. Interview Prep Co-Pilot unlocked.',
    },
    {
      scholarshipId: awardedSchId,
      fallbackName: isFemale
        ? 'AICTE Pragati Scholarship Scheme for Girl Students (Technical Degree)'
        : 'PM-YASASVI Post-Matric Scholarship for OBC, EBC and DNT Students',
      fallbackProvider: isFemale
        ? 'All India Council for Technical Education (AICTE)'
        : 'Ministry of Social Justice and Empowerment, Govt. of India',
      fallbackAmount: 50000,
      fallbackLabel: '₹50,000 / year',
      status: 'Awarded (Self-Reported)',
      pipelineStage: 'Awarded (Self-Reported)',
      round: 1,
      windowLabel: 'Student-Confirmed Award (Self-Reported) — Renewal Reminders Armed',
      nextRenewalDate: '2027-08-15',
      logDetail: 'Demo student self-reported winning the award and armed Year-2 renewal reminders for 2027-08-15.',
    },
    {
      scholarshipId: 'dst-inspire-she',
      fallbackName: 'INSPIRE Scholarship for Higher Education (SHE)',
      fallbackProvider: 'Department of Science and Technology (DST)',
      fallbackAmount: 80000,
      fallbackLabel: '₹60,000–₹80,000 / year',
      status: 'Not Selected (Self-Reported)',
      pipelineStage: 'Not Selected (Self-Reported)',
      round: 1,
      windowLabel: 'Self-reported outcome: Did not meet Natural/Basic Sciences stream criteria',
      nextRenewalDate: null,
      logDetail: 'Demo student recorded outcome as Not Selected against Basic Sciences criteria.',
    },
  ];

  const ts = nowIso();
  const stmt = db.prepare(
    `INSERT INTO student_applications (
      id, student_id, scholarship_id, scholarship_name, provider,
      award_amount_inr, award_label, tracking_id, status, pipeline_stage,
      active_round_number, interview_window_label, next_renewal_date,
      mapped_payload_json, attached_docs_json, agent_logs_json, renewal_json,
      submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  entries.forEach((item) => {
    const dbRec = getScholarshipById(db, item.scholarshipId);
    const sch = dbRec ? dbRecordToScholarship(dbRec) : null;
    const schName = sch?.name || item.fallbackName;
    const provider = sch?.provider || item.fallbackProvider;
    const awardINR = sch?.awardAmountINR || item.fallbackAmount;
    const awardLabel = sch?.awardLabel || item.fallbackLabel;

    let renewalObj: RenewalRecord | null = null;
    if (item.status === 'Awarded (Self-Reported)' && sch) {
      renewalObj = createInitialRenewalRecord(profile, sch);
    }

    const mappedPayload = {
      applicant_name: profile.fullName,
      email: profile.email,
      education_level: profile.educationLevel,
      institution: profile.institutionName,
      domicile_state: profile.domicileState,
      category: profile.category,
      annual_income_inr: String(Math.round(profile.annualFamilyIncomeLPA * 100000)),
      bank_ifsc: gapData.banking.ifscCode,
      aishe_code: gapData.institution.aisheCode,
    };

    const attachedDocs = [
      {
        label: 'Identity Proof',
        fileName: profile.documents.identity?.fileName || 'sample_aadhaar.pdf',
        source: 'Onboarding Vault',
      },
      {
        label: 'Academic Marksheet',
        fileName: profile.documents.academic?.fileName || 'sample_marksheet.pdf',
        source: 'Onboarding Vault',
      },
      {
        label: 'Income Certificate',
        fileName: profile.documents.income?.fileName || 'sample_income_cert.pdf',
        source: 'Onboarding Vault',
      },
    ];

    const logs = [
      {
        timestamp: ts,
        title: `Mapped & Validated ${schName}`,
        detail: 'Reused Onboarding Vault profile & normalized CGPA and IFSC automatically.',
      },
      {
        timestamp: ts,
        title: `Status Update: ${item.status}`,
        detail: item.logDetail,
      },
    ];

    stmt.run(
      `app-${crypto.randomUUID()}`,
      studentId,
      item.scholarshipId,
      schName,
      provider,
      awardINR,
      awardLabel,
      '',
      item.status,
      item.pipelineStage,
      item.round,
      item.windowLabel,
      item.nextRenewalDate,
      JSON.stringify(mappedPayload),
      JSON.stringify(attachedDocs),
      JSON.stringify(logs),
      renewalObj ? JSON.stringify(renewalObj) : null,
      ts,
      ts
    );
  });
}

export function loginDemoStudentAccount(
  db: DatabaseSync,
  presetId?: string
): StudentAccountSession {
  const preset = SAMPLE_PROFILES.find((p) => p.id === presetId) ?? SAMPLE_PROFILES[0];
  const email = preset.profile.email.toLowerCase();
  const gapData = buildDemoGapData(preset.profile);

  const existing = db
    .prepare('SELECT * FROM student_accounts WHERE LOWER(email) = ?')
    .get(email) as Record<string, unknown> | undefined;

  let studentId: string;
  if (existing) {
    studentId = String(existing.id);
  } else {
    studentId = `demo-${preset.id}`;
    const ts = nowIso();
    // Demo-only account can only be entered via explicit demo-login endpoint, not guessed password
    const randomUnreachableHash = hashPassword(crypto.randomBytes(24).toString('hex'));
    db.prepare(
      `INSERT INTO student_accounts (
        id, email, password_hash, full_name, is_demo, profile_json, gap_data_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`
    ).run(
      studentId,
      email,
      randomUnreachableHash,
      preset.profile.fullName,
      JSON.stringify(preset.profile),
      JSON.stringify(gapData),
      ts,
      ts
    );
  }

  seedDemoApplicationsForStudent(db, studentId, preset.profile, gapData);

  const row = db
    .prepare('SELECT * FROM student_accounts WHERE id = ?')
    .get(studentId) as Record<string, unknown>;
  const student = mapStudentRow(row);
  const token = issueSession(db, student.id);
  return { token, student };
}

export function getStudentBySessionToken(
  db: DatabaseSync,
  rawToken: string
): StudentAccountSession['student'] | null {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const sessionRow = db
    .prepare('SELECT student_id, expires_at FROM student_sessions WHERE token_hash = ?')
    .get(tokenHash) as { student_id: string; expires_at: string } | undefined;
  if (!sessionRow) return null;
  if (sessionRow.expires_at < nowIso()) {
    db.prepare('DELETE FROM student_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  const studentRow = db
    .prepare('SELECT * FROM student_accounts WHERE id = ?')
    .get(sessionRow.student_id) as Record<string, unknown> | undefined;
  if (!studentRow) return null;
  return mapStudentRow(studentRow);
}

export function deleteSessionToken(db: DatabaseSync, rawToken: string): void {
  if (!rawToken) return;
  db.prepare('DELETE FROM student_sessions WHERE token_hash = ?').run(hashToken(rawToken));
}

export function updateStudentProfileData(
  db: DatabaseSync,
  studentId: string,
  profile: StudentProfile,
  gapData?: CollectedGapData
): StudentAccountSession['student'] {
  const existingRow = db
    .prepare('SELECT * FROM student_accounts WHERE id = ?')
    .get(studentId) as Record<string, unknown> | undefined;
  if (!existingRow) {
    throw new Error('Student account not found.');
  }
  const existing = mapStudentRow(existingRow);
  const nextProfile: StudentProfile = {
    ...profile,
    email: existing.email,
    fullName: sanitizeText(profile.fullName, 120) || existing.fullName,
  };
  const nextGapData = gapData ?? existing.gapData;
  const ts = nowIso();

  db.prepare(
    `UPDATE student_accounts
     SET full_name = ?, profile_json = ?, gap_data_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextProfile.fullName,
    JSON.stringify(nextProfile),
    JSON.stringify(nextGapData),
    ts,
    studentId
  );

  const updated = db
    .prepare('SELECT * FROM student_accounts WHERE id = ?')
    .get(studentId) as Record<string, unknown>;
  return mapStudentRow(updated);
}

export function listStudentApplications(
  db: DatabaseSync,
  studentId: string
): StudentApplicationRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM student_applications
       WHERE student_id = ?
       ORDER BY submitted_at DESC, scholarship_name ASC`
    )
    .all(studentId) as Array<Record<string, unknown>>;
  return rows.map(mapApplicationRow);
}

export function upsertStudentApplications(
  db: DatabaseSync,
  studentId: string,
  apps: Array<{
    scholarshipId: string;
    scholarshipName: string;
    provider: string;
    awardAmountINR: number;
    awardLabel: string;
    trackingId?: string;
    status?: DashboardApplicationStatus;
    pipelineStage?: StudentApplicationRecord['pipelineStage'];
    activeRoundNumber?: number;
    interviewWindowLabel?: string;
    nextRenewalDate?: string | null;
    mappedPayload: Record<string, string>;
    attachedDocs: Array<{ label: string; fileName: string; source: string }>;
    agentLogs: Array<{ timestamp: string; title: string; detail: string }>;
    renewal?: RenewalRecord | null;
    submittedAt?: string;
  }>
): StudentApplicationRecord[] {
  const ts = nowIso();
  const stmt = db.prepare(
    `INSERT INTO student_applications (
      id, student_id, scholarship_id, scholarship_name, provider,
      award_amount_inr, award_label, tracking_id, status, pipeline_stage,
      active_round_number, interview_window_label, next_renewal_date,
      mapped_payload_json, attached_docs_json, agent_logs_json, renewal_json,
      submitted_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (student_id, scholarship_id) DO UPDATE SET
      tracking_id = excluded.tracking_id,
      status = excluded.status,
      pipeline_stage = excluded.pipeline_stage,
      active_round_number = excluded.active_round_number,
      interview_window_label = excluded.interview_window_label,
      next_renewal_date = excluded.next_renewal_date,
      mapped_payload_json = excluded.mapped_payload_json,
      attached_docs_json = excluded.attached_docs_json,
      agent_logs_json = excluded.agent_logs_json,
      renewal_json = excluded.renewal_json,
      updated_at = excluded.updated_at`
  );

  for (const app of apps) {
    if (
      app.status === 'Interview Scheduled (Self-Reported)' ||
      (app.status as string) === 'Interview Scheduled'
    ) {
      const explicitCheck = validateStatusTransition(
        app.scholarshipId,
        'Interview Scheduled (Self-Reported)'
      );
      if (!explicitCheck.ok) {
        throw new Error(explicitCheck.error);
      }
    }
    const requestedStatus = mapLegacyStatus(app.status || 'Ready to apply', app.scholarshipId);
    const check = validateStatusTransition(app.scholarshipId, requestedStatus);
    if (!check.ok) {
      throw new Error(check.error);
    }

    stmt.run(
      `app-${crypto.randomUUID()}`,
      studentId,
      app.scholarshipId,
      app.scholarshipName,
      app.provider,
      app.awardAmountINR,
      app.awardLabel,
      '',
      requestedStatus,
      app.pipelineStage ? mapLegacyStatus(app.pipelineStage, app.scholarshipId) : requestedStatus,
      app.activeRoundNumber ?? 1,
      app.interviewWindowLabel || 'Prepared in EduBridge — open official scholarship portal to submit',
      app.nextRenewalDate ?? null,
      JSON.stringify(app.mappedPayload || {}),
      JSON.stringify(app.attachedDocs || []),
      JSON.stringify(app.agentLogs || []),
      app.renewal ? JSON.stringify(app.renewal) : null,
      app.submittedAt || ts,
      ts
    );
  }

  return listStudentApplications(db, studentId);
}

export function updateStudentApplicationRecord(
  db: DatabaseSync,
  studentId: string,
  applicationId: string,
  patch: {
    status?: DashboardApplicationStatus;
    pipelineStage?: StudentApplicationRecord['pipelineStage'];
    activeRoundNumber?: number;
    interviewWindowLabel?: string;
    nextRenewalDate?: string | null;
    renewal?: RenewalRecord | null;
    appendLog?: { timestamp: string; title: string; detail: string };
  }
): StudentApplicationRecord {
  const row = db
    .prepare('SELECT * FROM student_applications WHERE id = ? AND student_id = ?')
    .get(applicationId, studentId) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error('Application record not found.');
  }

  const existing = mapApplicationRow(row);
  const nextStatus = patch.status ?? existing.status;

  if (patch.status) {
    const transition = validateStatusTransition(
      existing.scholarshipId,
      nextStatus,
      existing.status
    );
    if (!transition.ok) {
      throw new Error(transition.error);
    }
  } else if (
    nextStatus === 'Interview Scheduled (Self-Reported)' &&
    !getScholarshipProcessConfig(existing.scholarshipId).hasInterview
  ) {
    throw new Error(
      `Interview Scheduled (Self-Reported) is not applicable for "${existing.scholarshipId}" because it has no interview stage.`
    );
  }

  const nextPipeline = patch.pipelineStage ?? existing.pipelineStage;
  const nextRound = patch.activeRoundNumber ?? existing.activeRoundNumber;
  const nextWindow = patch.interviewWindowLabel ?? existing.interviewWindowLabel;
  const nextRenewalDate =
    patch.nextRenewalDate !== undefined ? patch.nextRenewalDate : existing.nextRenewalDate;
  const nextRenewal = patch.renewal !== undefined ? patch.renewal : existing.renewal;
  const nextLogs = patch.appendLog ? [...existing.agentLogs, patch.appendLog] : existing.agentLogs;
  const ts = nowIso();

  db.prepare(
    `UPDATE student_applications
     SET status = ?,
         pipeline_stage = ?,
         active_round_number = ?,
         interview_window_label = ?,
         next_renewal_date = ?,
         renewal_json = ?,
         agent_logs_json = ?,
         updated_at = ?
     WHERE id = ? AND student_id = ?`
  ).run(
    nextStatus,
    nextPipeline,
    nextRound,
    nextWindow,
    nextRenewalDate,
    nextRenewal ? JSON.stringify(nextRenewal) : null,
    JSON.stringify(nextLogs),
    ts,
    applicationId,
    studentId
  );

  const updated = db
    .prepare('SELECT * FROM student_applications WHERE id = ? AND student_id = ?')
    .get(applicationId, studentId) as Record<string, unknown>;
  return mapApplicationRow(updated);
}
