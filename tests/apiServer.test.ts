// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../server/index';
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

describe('EduBridge Express API & Sandboxed Portal', () => {
  it('handles health, matching, portal prepare, and enforces approval gate on submit', async () => {
    const app = createApp();

    const health = await invokeExpress(app, 'GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.json.status).toBe('ok');
    expect(health.json.catalogCount).toBeGreaterThanOrEqual(24);

    const profile = SAMPLE_PROFILES[0].profile;
    const matchRes = await invokeExpress(app, 'POST', '/api/agent/match', { profile });
    expect(matchRes.status).toBe(200);
    expect((matchRes.json.recommendedIds as string[]).length).toBeGreaterThanOrEqual(3);

    const gapData = createInitialGapData(profile);
    gapData.banking = {
      accountHolderName: profile.fullName,
      accountNumber: '384920194412',
      ifscCode: 'sbin0004192',
      bankName: 'SBI',
    };
    gapData.fees.annualTuitionFeeINR = '92000';

    const prepRes = await invokeExpress(app, 'POST', '/api/portal/prepare', {
      profile,
      scholarshipId: 'reliance-ug-stem',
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
  });
});
