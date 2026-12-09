import crypto from 'node:crypto';
import { Pool } from 'pg';
import type {
  CollectedGapData, DashboardApplicationStatus, RenewalRecord,
  StudentAccountSession, StudentApplicationRecord, StudentProfile,
} from '../../src/types/edubridge';
import { SAMPLE_PROFILES } from '../../src/data/sampleProfiles';
import { createInitialGapData } from '../../src/core/gapEngine';
import { isValidEmail, sanitizeText } from '../../src/core/sanitizer';
import {
  getScholarshipProcessConfig, mapLegacyStatus, normalizeStoredApplicationRecord,
  validateStatusTransition,
} from '../../src/core/applicationProcess';

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10_000 });
let schemaReady: Promise<void> | null = null;
const now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');
const hashPassword = (password: string) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
};
const verifyPassword = (password: string, stored: string) => {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
};

export async function ensurePostgresStudentSchema(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for persistent student accounts.');
  schemaReady ??= (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS student_accounts (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0 CHECK (is_demo IN (0,1)),
        profile_json TEXT NOT NULL, gap_data_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS student_sessions (
        token_hash TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES student_accounts(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS student_applications (
        id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES student_accounts(id) ON DELETE CASCADE,
        scholarship_id TEXT NOT NULL, scholarship_name TEXT NOT NULL, provider TEXT NOT NULL,
        award_amount_inr NUMERIC(12,2) NOT NULL DEFAULT 0, award_label TEXT NOT NULL, tracking_id TEXT NOT NULL,
        status TEXT NOT NULL, pipeline_stage TEXT NOT NULL, active_round_number INTEGER NOT NULL DEFAULT 1,
        interview_window_label TEXT NOT NULL, next_renewal_date TEXT, mapped_payload_json TEXT NOT NULL,
        attached_docs_json TEXT NOT NULL, agent_logs_json TEXT NOT NULL, renewal_json TEXT,
        submitted_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(student_id, scholarship_id)
      );
      CREATE INDEX IF NOT EXISTS idx_student_sessions_student ON student_sessions(student_id, expires_at);
      CREATE INDEX IF NOT EXISTS idx_student_apps_student ON student_applications(student_id, status);
    `);
  })();
  try { await schemaReady; } catch (error) { schemaReady = null; throw error; }
}

function mapStudent(row: Record<string, unknown>): StudentAccountSession['student'] {
  return { id: String(row.id), email: String(row.email), fullName: String(row.full_name), isDemo: Number(row.is_demo) === 1,
    profile: JSON.parse(String(row.profile_json)) as StudentProfile,
    gapData: JSON.parse(String(row.gap_data_json)) as CollectedGapData };
}
function mapApplication(row: Record<string, unknown>): StudentApplicationRecord {
  return normalizeStoredApplicationRecord({
    id: String(row.id), scholarshipId: String(row.scholarship_id), scholarshipName: String(row.scholarship_name),
    provider: String(row.provider), awardAmountINR: Number(row.award_amount_inr), awardLabel: String(row.award_label),
    trackingId: String(row.tracking_id), status: row.status as DashboardApplicationStatus,
    pipelineStage: row.pipeline_stage as StudentApplicationRecord['pipelineStage'],
    activeRoundNumber: Number(row.active_round_number), interviewWindowLabel: String(row.interview_window_label),
    nextRenewalDate: row.next_renewal_date ? String(row.next_renewal_date) : null,
    mappedPayload: JSON.parse(String(row.mapped_payload_json)), attachedDocs: JSON.parse(String(row.attached_docs_json)),
    agentLogs: JSON.parse(String(row.agent_logs_json)), renewal: row.renewal_json ? JSON.parse(String(row.renewal_json)) as RenewalRecord : null,
    submittedAt: String(row.submitted_at), updatedAt: String(row.updated_at),
  });
}
async function issueSession(studentId: string) {
  const token = crypto.randomBytes(32).toString('hex');
  const created = now();
  const expires = new Date(Date.now() + 7 * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  await pool.query('INSERT INTO student_sessions(token_hash,student_id,created_at,expires_at) VALUES($1,$2,$3,$4)', [hashToken(token), studentId, created, expires]);
  return token;
}
async function applications(studentId: string): Promise<StudentApplicationRecord[]> {
  const { rows } = await pool.query('SELECT * FROM student_applications WHERE student_id=$1 ORDER BY submitted_at DESC, scholarship_name ASC', [studentId]);
  return rows.map(mapApplication);
}
export async function pgRegisterStudentAccount(input: { email: string; password: string; profile: StudentProfile; gapData?: CollectedGapData }): Promise<StudentAccountSession> {
  await ensurePostgresStudentSchema();
  const email = sanitizeText(input.email, 160).toLowerCase();
  if (!isValidEmail(email)) throw new Error('Please enter a valid email address.');
  if (typeof input.password !== 'string' || input.password.length < 6) throw new Error('Password must be at least 6 characters.');
  const fullName = sanitizeText(input.profile?.fullName || '', 120);
  if (!fullName) throw new Error('Student full name is required.');
  const id = `stu-${crypto.randomUUID()}`; const ts = now();
  const profile = { ...input.profile, email, fullName }; const gapData = input.gapData ?? createInitialGapData(profile);
  try {
    await pool.query('INSERT INTO student_accounts(id,email,password_hash,full_name,is_demo,profile_json,gap_data_json,created_at,updated_at) VALUES($1,$2,$3,$4,0,$5,$6,$7,$7)',
      [id,email,hashPassword(input.password),fullName,JSON.stringify(profile),JSON.stringify(gapData),ts]);
  } catch (error) { if ((error as { code?: string }).code === '23505') throw new Error('An account with this email already exists. Please use Student Login.'); throw error; }
  return { token: await issueSession(id), student: { id,email,fullName,isDemo:false,profile,gapData } };
}
export async function pgLoginStudentAccount(emailInput: string, password: string): Promise<StudentAccountSession> {
  await ensurePostgresStudentSchema(); const email = sanitizeText(emailInput,160).toLowerCase();
  if (!isValidEmail(email) || !password) throw new Error('Valid email and password are required.');
  const { rows } = await pool.query('SELECT * FROM student_accounts WHERE LOWER(email)=$1', [email]);
  if (!rows[0] || !verifyPassword(password,String(rows[0].password_hash))) throw new Error('Invalid email or password.');
  const student = mapStudent(rows[0]); return { token: await issueSession(student.id), student };
}
export async function pgLoginDemoStudentAccount(presetId?: string): Promise<StudentAccountSession> {
  await ensurePostgresStudentSchema();
  const preset = SAMPLE_PROFILES.find((p) => p.id === presetId) ?? SAMPLE_PROFILES[0];
  const email = preset.profile.email.toLowerCase(); const ts = now();
  const profile = preset.profile; const gapData = createInitialGapData(profile); const id = `demo-${preset.id}`;
  await pool.query(`INSERT INTO student_accounts(id,email,password_hash,full_name,is_demo,profile_json,gap_data_json,created_at,updated_at)
    VALUES($1,$2,$3,$4,1,$5,$6,$7,$7) ON CONFLICT(email) DO UPDATE SET profile_json=EXCLUDED.profile_json,gap_data_json=EXCLUDED.gap_data_json,updated_at=EXCLUDED.updated_at`,
    [id,email,hashPassword(crypto.randomBytes(24).toString('hex')),profile.fullName,JSON.stringify(profile),JSON.stringify(gapData),ts]);
  const found = await pool.query('SELECT * FROM student_accounts WHERE email=$1',[email]); const student = mapStudent(found.rows[0]);
  return { token: await issueSession(student.id), student };
}
export async function pgGetStudentBySessionToken(token: string) {
  await ensurePostgresStudentSchema(); if (!token) return null;
  const hash = hashToken(token); const { rows } = await pool.query(`SELECT a.*,s.expires_at FROM student_sessions s JOIN student_accounts a ON a.id=s.student_id WHERE s.token_hash=$1`,[hash]);
  if (!rows[0]) return null;
  if (String(rows[0].expires_at) < now()) { await pool.query('DELETE FROM student_sessions WHERE token_hash=$1',[hash]); return null; }
  return mapStudent(rows[0]);
}
export async function pgDeleteSessionToken(token: string) { await ensurePostgresStudentSchema(); if (token) await pool.query('DELETE FROM student_sessions WHERE token_hash=$1',[hashToken(token)]); }
export async function pgUpdateStudentProfileData(studentId: string, profile: StudentProfile, gapData?: CollectedGapData) {
  await ensurePostgresStudentSchema(); const { rows } = await pool.query('SELECT * FROM student_accounts WHERE id=$1',[studentId]);
  if (!rows[0]) throw new Error('Student account not found.'); const existing=mapStudent(rows[0]);
  const next={...profile,email:existing.email,fullName:sanitizeText(profile.fullName,120)||existing.fullName}; const gaps=gapData??existing.gapData;
  await pool.query('UPDATE student_accounts SET full_name=$1,profile_json=$2,gap_data_json=$3,updated_at=$4 WHERE id=$5',[next.fullName,JSON.stringify(next),JSON.stringify(gaps),now(),studentId]);
  return { ...existing,fullName:next.fullName,profile:next,gapData:gaps };
}
export async function pgListStudentApplications(studentId: string) { await ensurePostgresStudentSchema(); return applications(studentId); }
type AppInput = { scholarshipId:string; scholarshipName:string; provider:string; awardAmountINR:number; awardLabel:string; trackingId?:string; status?:DashboardApplicationStatus; pipelineStage?:StudentApplicationRecord['pipelineStage']; activeRoundNumber?:number; interviewWindowLabel?:string; nextRenewalDate?:string|null; mappedPayload:Record<string,string>; attachedDocs:Array<{label:string;fileName:string;source:string}>; agentLogs:Array<{timestamp:string;title:string;detail:string}>; renewal?:RenewalRecord|null; submittedAt?:string };
export async function pgUpsertStudentApplications(studentId: string, apps: AppInput[]) {
  await ensurePostgresStudentSchema(); const ts=now();
  for(const app of apps){
    if(app.status==='Interview Scheduled (Self-Reported)' || (app.status as string)==='Interview Scheduled'){const check=validateStatusTransition(app.scholarshipId,'Interview Scheduled (Self-Reported)');if(!check.ok)throw new Error(check.error);}
    const status=mapLegacyStatus(app.status||'Ready to apply',app.scholarshipId); const check=validateStatusTransition(app.scholarshipId,status);if(!check.ok)throw new Error(check.error);
    await pool.query(`INSERT INTO student_applications(id,student_id,scholarship_id,scholarship_name,provider,award_amount_inr,award_label,tracking_id,status,pipeline_stage,active_round_number,interview_window_label,next_renewal_date,mapped_payload_json,attached_docs_json,agent_logs_json,renewal_json,submitted_at,updated_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,'',$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$17)
      ON CONFLICT(student_id,scholarship_id) DO UPDATE SET tracking_id=EXCLUDED.tracking_id,status=EXCLUDED.status,pipeline_stage=EXCLUDED.pipeline_stage,active_round_number=EXCLUDED.active_round_number,interview_window_label=EXCLUDED.interview_window_label,next_renewal_date=EXCLUDED.next_renewal_date,mapped_payload_json=EXCLUDED.mapped_payload_json,attached_docs_json=EXCLUDED.attached_docs_json,agent_logs_json=EXCLUDED.agent_logs_json,renewal_json=EXCLUDED.renewal_json,updated_at=EXCLUDED.updated_at`,
      [`app-${crypto.randomUUID()}`,studentId,app.scholarshipId,app.scholarshipName,app.provider,app.awardAmountINR,app.awardLabel,status,app.pipelineStage?mapLegacyStatus(app.pipelineStage,app.scholarshipId):status,app.activeRoundNumber??1,app.interviewWindowLabel||'Prepared in EduBridge — open official scholarship portal to submit',app.nextRenewalDate??null,JSON.stringify(app.mappedPayload||{}),JSON.stringify(app.attachedDocs||[]),JSON.stringify(app.agentLogs||[]),app.renewal?JSON.stringify(app.renewal):null,app.submittedAt||ts]);
  }
  return applications(studentId);
}
export async function pgUpdateStudentApplicationRecord(studentId:string, applicationId:string, patch: {status?:DashboardApplicationStatus;pipelineStage?:StudentApplicationRecord['pipelineStage'];activeRoundNumber?:number;interviewWindowLabel?:string;nextRenewalDate?:string|null;renewal?:RenewalRecord|null;appendLog?:{timestamp:string;title:string;detail:string}}) {
  await ensurePostgresStudentSchema(); const {rows}=await pool.query('SELECT * FROM student_applications WHERE id=$1 AND student_id=$2',[applicationId,studentId]);if(!rows[0])throw new Error('Application record not found.');
  const old=mapApplication(rows[0]); const status=patch.status??old.status;
  if(patch.status){const check=validateStatusTransition(old.scholarshipId,status,old.status);if(!check.ok)throw new Error(check.error);}else if(status==='Interview Scheduled (Self-Reported)'&&!getScholarshipProcessConfig(old.scholarshipId).hasInterview)throw new Error(`Interview Scheduled (Self-Reported) is not applicable for "${old.scholarshipId}" because it has no interview stage.`);
  const logs=patch.appendLog?[...old.agentLogs,patch.appendLog]:old.agentLogs; const renewal=patch.renewal!==undefined?patch.renewal:old.renewal;
  await pool.query(`UPDATE student_applications SET status=$1,pipeline_stage=$2,active_round_number=$3,interview_window_label=$4,next_renewal_date=$5,renewal_json=$6,agent_logs_json=$7,updated_at=$8 WHERE id=$9 AND student_id=$10`,
    [status,patch.pipelineStage??old.pipelineStage,patch.activeRoundNumber??old.activeRoundNumber,patch.interviewWindowLabel??old.interviewWindowLabel,patch.nextRenewalDate!==undefined?patch.nextRenewalDate:old.nextRenewalDate,renewal?JSON.stringify(renewal):null,JSON.stringify(logs),now(),applicationId,studentId]);
  return mapApplication((await pool.query('SELECT * FROM student_applications WHERE id=$1 AND student_id=$2',[applicationId,studentId])).rows[0]);
}
