// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/index';
import { openScholarshipDb } from '../server/db/scholarshipDb';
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
  it('handles health, SQLite catalog, matching, portal prepare, and enforces approval gate on submit', async () => {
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
    expect(prepared.status).toBe('awaiting_approval');

    const unapprovedRes = await invokeExpress(app, 'POST', '/api/portal/submit', {
      prepared,
    });
    expect(unapprovedRes.status).toBe(422);

    const approvedRes = await invokeExpress(app, 'POST', '/api/portal/submit', {
      prepared: { ...prepared, humanApproved: true, declarationAccepted: true },
    });
    expect(approvedRes.status).toBe(200);
    const submitted = approvedRes.json.submitted as { status: string; trackingId: string };
    expect(submitted.status).toBe('submitted');
    expect(submitted.trackingId).toMatch(/^EB-2026-/);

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

    // Persist an application for the registered student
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
            trackingId: 'EB-2026-FFE01',
            status: 'Under Process',
            pipelineStage: 'Submitted',
            activeRoundNumber: 1,
            interviewWindowLabel: 'Document verification',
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
    const savedApps = saveApp.json.applications as Array<{ id: string; status: string }>;
    expect(savedApps).toHaveLength(1);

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

    // Demo quick-login seeds multi-status applications
    const demo = await invokeExpress(app, 'POST', '/api/auth/demo-login', {
      presetId: 'aarav-stem-obc',
    });
    expect(demo.status).toBe(200);
    const demoApps = demo.json.applications as Array<{ status: string }>;
    expect(demoApps.some((a) => a.status === 'Under Process')).toBe(true);
    expect(demoApps.some((a) => a.status === 'Interview Scheduled')).toBe(true);
    expect(demoApps.some((a) => a.status === 'Awarded')).toBe(true);
    expect(demoApps.some((a) => a.status === 'Rejected')).toBe(true);

    db.close();
  });
});
