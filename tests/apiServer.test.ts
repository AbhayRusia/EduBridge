// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/index';
import { openScholarshipDb } from '../server/db/scholarshipDb';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SAMPLE_PROFILES } from '../src/data/sampleProfiles';
import { createInitialGapData } from '../src/core/gapEngine';

function invokeExpress(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const raw = body !== undefined ? JSON.stringify(body) : '';
    const reqStream = Readable.from(raw ? [Buffer.from(raw)] : []);
    const normalizedHeaders: Record<string, string> = {
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(raw)),
    };
    if (extraHeaders) {
      for (const [k, v] of Object.entries(extraHeaders)) {
        normalizedHeaders[k.toLowerCase()] = v;
      }
    }

    const req = Object.assign(reqStream, {
      method,
      url,
      headers: normalizedHeaders,
      socket: {},
      connection: {},
    }) as unknown as IncomingMessage;

    const chunks: Buffer[] = [];
    const headers: Record<string, string | string[]> = {};
    let statusCode = 200;

    const resObj = {
      statusCode: 200,
      setHeader(k: string, v: string | string[]) {
        headers[k.toLowerCase()] = v;
      },
      getHeader(k: string) {
        return headers[k.toLowerCase()];
      },
      removeHeader(k: string) {
        delete headers[k.toLowerCase()];
      },
      writeHead(code: number) {
        statusCode = code;
        return this;
      },
      write(chunk: Buffer | string) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        return true;
      },
      end(chunk?: Buffer | string) {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const finalStatus = resObj.statusCode !== 200 ? resObj.statusCode : statusCode;
        const text = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ status: finalStatus, json: text ? JSON.parse(text) : {} });
        } catch (err) {
          reject(err);
        }
      },
      on() {
        return this;
      },
      once() {
        return this;
      },
      emit() {
        return false;
      },
    };

    app(req, resObj as unknown as ServerResponse);
  });
}

describe('EduBridge Express API & Auth/Application Persistence (SQLite-Backed)', () => {
  it('handles health, SQLite catalog, matching, portal prepare, and returns 404 for removed /api/portal/submit', async () => {
    const db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: true });
    const app = createApp({ db });

    const health = await invokeExpress(app, 'GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.json.status).toBe('ok');
    expect(health.json.catalogCount).toBeGreaterThanOrEqual(11);

    const catalogRes = await invokeExpress(app, 'GET', '/api/scholarships');
    expect(catalogRes.status).toBe(200);
    expect((catalogRes.json.scholarships as unknown[]).length).toBeGreaterThanOrEqual(11);

    const profile = SAMPLE_PROFILES[1].profile;
    const matchRes = await invokeExpress(app, 'POST', '/api/agent/match', { profile });
    expect(matchRes.status).toBe(200);
    expect((matchRes.json.recommendedIds as string[]).length).toBe(1);
    const excludedCounts = matchRes.json.excludedCounts as { unverified: number; closed: number };
    expect(excludedCounts.unverified).toBe(6);
    expect(excludedCounts.closed).toBe(1);

    const gapData = createInitialGapData(profile);
    gapData.banking = {
      accountHolderName: profile.fullName,
      accountNumber: '384920194412',
      ifscCode: 'sbin0004192',
      bankName: 'SBI',
    };
    gapData.institution = {
      aisheCode: 'C-14209',
      nodalOfficerEmail: 'nodal@coep.edu.in',
      enrollmentNumber: '2026COEP001',
    };

    const prepRes = await invokeExpress(app, 'POST', '/api/portal/prepare', {
      profile,
      scholarshipId: 'nsp-pm-usp-csscus',
      gapData,
    });
    expect(prepRes.status).toBe(200);
    const prepared = prepRes.json.prepared as Record<string, unknown>;
    expect(prepared.status).toBe('ready_to_apply');
    expect(prepared.readyForPortal).toBe(true);
    expect('trackingId' in prepared).toBe(false);

    // Simulated /api/portal/submit endpoint has been removed
    const submitRes = await invokeExpress(app, 'POST', '/api/portal/submit', {
      prepared,
    });
    expect(submitRes.status).toBe(404);

    db.close();
  });

  it('registers, logs in, protects student routes with Bearer auth, and seeds demo accounts in SQLite', async () => {
    const db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: true });
    const app = createApp({ db });

    // Unauthenticated student route must reject
    const unauth = await invokeExpress(app, 'GET', '/api/student/applications');
    expect(unauth.status).toBe(401);

    // Register a new student
    const sampleProfile = {
      ...SAMPLE_PROFILES[0].profile,
      email: 'new.student@college.edu.in',
      fullName: 'Riya Verma',
    };
    const reg = await invokeExpress(app, 'POST', '/api/auth/register', {
      email: sampleProfile.email,
      password: 'TestUserPass99',
      profile: sampleProfile,
    });
    expect(reg.status).toBe(201);
    const regToken = reg.json.token as string;
    expect(regToken).toBeTruthy();

    // Persist a prepared scholarship record for the registered student
    const saveApp = await invokeExpress(
      app,
      'POST',
      '/api/student/applications',
      {
        applications: [
          {
            scholarshipId: 'ffe-professional-ug',
            scholarshipName: 'Foundation for Excellence (FFE) Scholarship',
            provider: 'FFE',
            awardAmountINR: 50000,
            awardLabel: '₹50,000 / year',
            status: 'Ready to apply',
            pipelineStage: 'Ready to apply',
            activeRoundNumber: 1,
            interviewWindowLabel: 'Prepared in EduBridge — open official portal to submit',
            nextRenewalDate: null,
            mappedPayload: { applicant_name: 'Riya Verma' },
            attachedDocs: [],
            agentLogs: [],
            renewal: null,
          },
        ],
      },
      { Authorization: `Bearer ${regToken}` }
    );
    expect(saveApp.status).toBe(201);
    const savedApps = saveApp.json.applications as Array<{ id: string; status: string; trackingId: string }>;
    expect(savedApps).toHaveLength(1);
    expect(savedApps[0].status).toBe('Ready to apply');
    expect(savedApps[0].trackingId).toBe('');

    // Wrong password rejected
    const badLogin = await invokeExpress(app, 'POST', '/api/auth/login', {
      email: sampleProfile.email,
      password: 'WrongPassword',
    });
    expect(badLogin.status).toBe(401);

    // Correct login returns saved applications
    const goodLogin = await invokeExpress(app, 'POST', '/api/auth/login', {
      email: sampleProfile.email,
      password: 'TestUserPass99',
    });
    expect(goodLogin.status).toBe(200);
    expect((goodLogin.json.applications as unknown[]).length).toBe(1);

    // Demo quick-login seeds multi-status self-reported applications cleanly by scheme process
    const demo = await invokeExpress(app, 'POST', '/api/auth/demo-login', {
      presetId: 'aarav-stem-obc',
    });
    expect(demo.status).toBe(200);
    const demoApps = demo.json.applications as Array<{ scholarshipId: string; status: string; trackingId: string }>;
    const pmUspDemo = demoApps.find((a) => a.scholarshipId === 'nsp-pm-usp-csscus');
    const ffeDemo = demoApps.find((a) => a.scholarshipId === 'ffe-professional-ug');
    expect(pmUspDemo?.status).toBe('Document Verification (Self-Reported)');
    expect(ffeDemo?.status).toBe('Interview Scheduled (Self-Reported)');
    expect(demoApps.some((a) => a.status === 'Awarded (Self-Reported)')).toBe(true);
    expect(demoApps.some((a) => a.status === 'Not Selected (Self-Reported)')).toBe(true);
    expect(demoApps.every((a) => a.trackingId === '')).toBe(true);

    // Reject creating or updating PM-USP with Interview Scheduled (Self-Reported)
    const invalidPmCreate = await invokeExpress(
      app,
      'POST',
      '/api/student/applications',
      {
        applications: [
          {
            scholarshipId: 'nsp-pm-usp-csscus',
            scholarshipName: 'PM-USP Central Sector Scheme',
            provider: 'DoHE',
            awardAmountINR: 20000,
            awardLabel: '₹12,000–₹20,000 / year',
            status: 'Interview Scheduled (Self-Reported)',
            pipelineStage: 'Interview Scheduled (Self-Reported)',
            activeRoundNumber: 1,
            interviewWindowLabel: 'Invalid',
            nextRenewalDate: null,
            mappedPayload: {},
            attachedDocs: [],
            agentLogs: [],
            renewal: null,
          },
        ],
      },
      { Authorization: `Bearer ${regToken}` }
    );
    expect(invalidPmCreate.status).toBe(400);

    // Valid Ready to apply PM-USP advances through non-interview stages only
    const validPmCreate = await invokeExpress(
      app,
      'POST',
      '/api/student/applications',
      {
        applications: [
          {
            scholarshipId: 'nsp-pm-usp-csscus',
            scholarshipName: 'PM-USP Central Sector Scheme',
            provider: 'DoHE',
            awardAmountINR: 20000,
            awardLabel: '₹12,000–₹20,000 / year',
            status: 'Ready to apply',
            pipelineStage: 'Ready to apply',
            activeRoundNumber: 1,
            interviewWindowLabel: 'Prepared in EduBridge — open official portal to submit',
            nextRenewalDate: null,
            mappedPayload: {},
            attachedDocs: [],
            agentLogs: [],
            renewal: null,
          },
        ],
      },
      { Authorization: `Bearer ${regToken}` }
    );
    expect(validPmCreate.status).toBe(201);
    const pmApp = (validPmCreate.json.applications as Array<{ id: string; scholarshipId: string }>).find(
      (a) => a.scholarshipId === 'nsp-pm-usp-csscus'
    )!;
    const ffeApp = (validPmCreate.json.applications as Array<{ id: string; scholarshipId: string }>).find(
      (a) => a.scholarshipId === 'ffe-professional-ug'
    )!;

    const blockedPmPatch = await invokeExpress(
      app,
      'PATCH',
      `/api/student/applications/${pmApp.id}`,
      {
        status: 'Interview Scheduled (Self-Reported)',
        pipelineStage: 'Interview Scheduled (Self-Reported)',
      },
      { Authorization: `Bearer ${regToken}` }
    );
    expect(blockedPmPatch.status).toBe(400);

    const docVerPatch = await invokeExpress(
      app,
      'PATCH',
      `/api/student/applications/${pmApp.id}`,
      {
        status: 'Document Verification (Self-Reported)',
        pipelineStage: 'Document Verification (Self-Reported)',
      },
      { Authorization: `Bearer ${regToken}` }
    );
    expect(docVerPatch.status).toBe(200);
    expect((docVerPatch.json.application as { status: string }).status).toBe(
      'Document Verification (Self-Reported)'
    );

    // Interview-enabled scheme progresses Under Review (Self-Reported) -> Interview Scheduled (Self-Reported)
    await invokeExpress(
      app,
      'PATCH',
      `/api/student/applications/${ffeApp.id}`,
      {
        status: 'Under Review (Self-Reported)',
        pipelineStage: 'Under Review (Self-Reported)',
      },
      { Authorization: `Bearer ${regToken}` }
    );
    const ffeInterviewPatch = await invokeExpress(
      app,
      'PATCH',
      `/api/student/applications/${ffeApp.id}`,
      {
        status: 'Interview Scheduled (Self-Reported)',
        pipelineStage: 'Interview Scheduled (Self-Reported)',
      },
      { Authorization: `Bearer ${regToken}` }
    );
    expect(ffeInterviewPatch.status).toBe(200);
    expect((ffeInterviewPatch.json.application as { status: string }).status).toBe(
      'Interview Scheduled (Self-Reported)'
    );

    db.close();
  });

  it('migrates legacy SQLite CHECK constraints and clears erroneous PM-USP Interview Scheduled rows on startup', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edubridge-mig-'));
    const dbFile = path.join(tmpDir, 'legacy.db');

    const rawDb = new DatabaseSync(dbFile);
    rawDb.exec(`
      CREATE TABLE student_accounts (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        full_name TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        profile_json TEXT NOT NULL,
        gap_data_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE student_applications (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL REFERENCES student_accounts(id) ON DELETE CASCADE,
        scholarship_id TEXT NOT NULL,
        scholarship_name TEXT NOT NULL,
        provider TEXT NOT NULL,
        award_amount_inr NUMERIC(12, 2) NOT NULL DEFAULT 0,
        award_label TEXT NOT NULL,
        tracking_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('Under Process', 'Interview Scheduled', 'Awarded', 'Rejected')),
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
      INSERT INTO student_accounts VALUES (
        'stu-abhay', 'abhay@example.com', 'salt:hash', 'Abhay Rusia', 0, '{}', '{}', '2026-12-08T10:00:00Z', '2026-12-08T10:00:00Z'
      );
      INSERT INTO student_applications VALUES (
        'app-pm', 'stu-abhay', 'nsp-pm-usp-csscus', 'PM-USP Central Sector Scheme', 'DoHE',
        20000, '₹12,000–₹20,000 / year', 'EB-2026-NPUC-2.406', 'Interview Scheduled', 'Round 1 Interview',
        1, '1 Round(s): Document & Eligibility Verification Briefing', NULL, '{}', '[]', '[]', NULL,
        '2026-12-08T10:00:00Z', '2026-12-08T10:00:00Z'
      );
    `);
    rawDb.close();

    const migratedDb = openScholarshipDb({ dbPath: dbFile, seedIfEmpty: true });
    const fixedRow = migratedDb
      .prepare('SELECT status, pipeline_stage, interview_window_label FROM student_applications WHERE id = ?')
      .get('app-pm') as { status: string; pipeline_stage: string; interview_window_label: string };

    expect(fixedRow.status).toBe('Status not confirmed');
    expect(fixedRow.pipeline_stage).toBe('Status not confirmed');
    expect(fixedRow.interview_window_label).toContain('no interview');
    migratedDb.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
