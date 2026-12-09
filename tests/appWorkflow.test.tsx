import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import App from '../src/App';
import { createApp } from '../server/index';
import { openScholarshipDb } from '../server/db/scholarshipDb';

function invokeExpress(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string,
  body?: unknown
): Promise<{ status: number; jsonText: string }> {
  return new Promise((resolve) => {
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
        resolve({ status: finalStatus, jsonText: Buffer.concat(chunks).toString('utf8') });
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

describe('EduBridge End-to-End 6-Stage UI Workflow (SQLite-Backed)', () => {
  let db: ReturnType<typeof openScholarshipDb>;

  beforeEach(() => {
    db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: true });
    const expressApp = createApp({ db });

    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const method = init?.method || 'GET';
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      const { status, jsonText } = await invokeExpress(expressApp, method, urlStr, parsedBody);
      return new Response(jsonText, {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    db.close();
  });

  it('completes onboarding -> SQLite matching -> gap collection -> approval gate -> interview -> renewal', async () => {
    render(<App />);

    // Stage 1: Sample profile loaded by default (Aarav Sharma)
    expect(screen.getByDisplayValue('Aarav Sharma')).toBeInTheDocument();

    // Proceed to Stage 2 (queries /api/agent/match backed by SQLite)
    fireEvent.click(
      screen.getByRole('button', { name: /Save Profile & Run Autonomous Matching/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Found \d+ Eligible Scholarships/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/SQLite Verification Gate:/i)).toBeInTheDocument();

    // Proceed to Stage 3
    fireEvent.click(
      screen.getByRole('button', { name: /Collect Missing Scholarship-Specific Items/i })
    );
    expect(
      screen.getByText(/Only Collect Missing & Scholarship-Specific Items/i)
    ).toBeInTheDocument();

    // Quick-fill shared gap fields and AI-draft essays if any are present
    fireEvent.click(
      screen.getByRole('button', { name: /Quick-Fill Shared Gap Fields & Docs/i })
    );
    const draftAllBtn = screen.queryByRole('button', {
      name: /Draft All Essays with EduBridge AI/i,
    });
    if (draftAllBtn) {
      fireEvent.click(draftAllBtn);
    }

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /Launch Autonomous Auto-Apply Agent/i })
      ).not.toBeDisabled();
    });

    // Proceed to Stage 4
    fireEvent.click(
      screen.getByRole('button', { name: /Launch Autonomous Auto-Apply Agent/i })
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Run Autonomous Auto-Apply Agent/i })
    );

    // Wait for preparation & Human Approval Gate
    await waitFor(
      () => {
        expect(screen.getByText(/Human Approval Gate Active/i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Check declarations and approve all
    const checkboxes = screen.getAllByRole('checkbox', {
      name: /I have reviewed the mapped fields/i,
    });
    checkboxes.forEach((cb) => fireEvent.click(cb));

    fireEvent.click(
      screen.getByRole('button', { name: /Approve & Submit All Reviewed/i })
    );

    await waitFor(() => {
      expect(screen.getAllByText(/EB-2026-/i).length).toBeGreaterThanOrEqual(1);
    });

    // Proceed to Stage 5 Interview Hub
    fireEvent.click(
      screen.getByRole('button', { name: /Open Multi-Round Interview Prep Hub/i })
    );
    await waitFor(() => {
      expect(screen.getByText(/Interview Prep Hub/i)).toBeInTheDocument();
    });

    // Switch to Clarity MCQs tab
    fireEvent.click(screen.getByRole('tab', { name: /Clarity MCQs/i }));
    await waitFor(() => {
      expect(screen.getByText(/Test factual recall/i)).toBeInTheDocument();
    });

    // Mark Awarded -> Open Stage 6 Renewal Tracker
    const awardButtons = screen.getAllByRole('button', {
      name: /Mark Awarded → Renewal/i,
    });
    fireEvent.click(awardButtons[0]);

    await waitFor(() => {
      expect(
        screen.getByText(/Protect Your Award Across Every Academic Year/i)
      ).toBeInTheDocument();
    });

    // Advance timeline to trigger urgent/open renewal notification
    fireEvent.click(
      screen.getByRole('button', { name: /Simulate Next Academic Year/i })
    );
    expect(screen.getByText(/Upcoming Renewal Alert/i)).toBeInTheDocument();
  }, 15000);
});
