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
  body?: unknown
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const raw = body !== undefined ? JSON.stringify(body) : '';
    const reqStream = Readable.from(raw ? [Buffer.from(raw)] : []);
    const req = Object.assign(reqStream, {
      method,
      url,
      headers: {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(raw)),
      },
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

describe('EduBridge Express API & Sandboxed Portal (SQLite-Backed)', () => {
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

    // Ananya Deshmukh (1st Year Female, EWS, 2.1 LPA) matches both PM-USP CSSCUS & AICTE Pragati,
    // and central-govt exclusivity selects 1 optimal central/statutory scheme.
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

    // Unapproved submit must fail with 422
    const unapprovedRes = await invokeExpress(app, 'POST', '/api/portal/submit', {
      prepared,
    });
    expect(unapprovedRes.status).toBe(422);

    // Approved submit succeeds
    const approvedRes = await invokeExpress(app, 'POST', '/api/portal/submit', {
      prepared: { ...prepared, humanApproved: true, declarationAccepted: true },
    });
    expect(approvedRes.status).toBe(200);
    const submitted = approvedRes.json.submitted as { status: string; trackingId: string };
    expect(submitted.status).toBe('submitted');
    expect(submitted.trackingId).toMatch(/^EB-2026-/);

    db.close();
  });
});
