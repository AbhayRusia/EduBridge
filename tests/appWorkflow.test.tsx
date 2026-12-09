import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import App from '../src/App';
import { createApp } from '../server/index';
import { openScholarshipDb } from '../server/db/scholarshipDb';

function normalizeHeaders(headersInit?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headersInit) return out;
  if (headersInit instanceof Headers) {
    headersInit.forEach((v, k) => {
      out[k.toLowerCase()] = v;
    });
  } else if (Array.isArray(headersInit)) {
    for (const [k, v] of headersInit) {
      out[k.toLowerCase()] = v;
    }
  } else {
    for (const [k, v] of Object.entries(headersInit)) {
      if (v !== undefined) out[k.toLowerCase()] = String(v);
    }
  }
  return out;
}

function invokeExpress(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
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
        ...(extraHeaders || {}),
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

describe('EduBridge 5-Page Autonomous Scholarship Portal Workflow', () => {
  let db: ReturnType<typeof openScholarshipDb>;

  beforeEach(() => {
    window.localStorage.clear();
    window.history.pushState({}, '', '/');
    window.scrollTo = vi.fn();
    db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: true });
    const expressApp = createApp({ db });

    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const method = init?.method || 'GET';
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      const reqHeaders = normalizeHeaders(init?.headers);
      const { status, jsonText } = await invokeExpress(
        expressApp,
        method,
        urlStr,
        parsedBody,
        reqHeaders
      );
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

  it('completes Page 1 directory -> Page 2 registration -> Page 3 recommendations -> Page 4 gaps & approval -> Page 5 dashboard', async () => {
    render(<App />);

    // Page 1: Landing & Directory
    expect(
      screen.getByRole('heading', { name: /Verified Scholarship Directory/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Register Now/i }));

    // Page 2: Multi-step Onboarding
    expect(
      screen.getByRole('heading', { name: /Register Once/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Auto-Fill Aarav/i }));
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'aarav.new@college.edu.in' },
    });
    fireEvent.change(screen.getByLabelText(/Account Password/i), {
      target: { value: 'StudentPass2026' },
    });

    // Jump to Step 3 and submit
    fireEvent.click(screen.getByRole('button', { name: /Step 3: 5 Core Document Cards/i }));
    fireEvent.click(
      screen.getByRole('button', { name: /Create Account & Find Eligible Scholarships/i })
    );

    // Page 3: Eligible Scholarship Recommendations
    await waitFor(() => {
      expect(
        screen.getByText(/Eligible Scholarships Found for Your Profile/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/SQLite Verification Gate:/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Collect Missing Details & Checklists/i }));

    // Page 4: Application Preparation & Document Checklist
    expect(
      screen.getByText(/Prepare Missing Details Across/i)
    ).toBeInTheDocument();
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
        screen.getByRole('button', { name: /Review Prepared Packs & Official Portals/i })
      ).not.toBeDisabled();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Review Prepared Packs & Official Portals/i })
    );

    // Preparation Summary & Official Portals view (no Auto-Apply or Approve & Submit)
    await waitFor(
      () => {
        expect(
          screen.getByText(/Review Your Prepared Details & Apply on Official Websites/i)
        ).toBeInTheDocument();
        expect(screen.getAllByText('Ready to apply').length).toBeGreaterThanOrEqual(1);
      },
      { timeout: 5000 }
    );
    expect(
      screen.getByText(/EduBridge does not upload your data to or submit applications/i)
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve & Submit/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/EB-2026-/i)).not.toBeInTheDocument();

    // Clicking Open Official Application Page links externally and transitions status cleanly
    const openOfficialLinks = screen.getAllByRole('link', {
      name: /Open Official Application Page/i,
    });
    expect(openOfficialLinks.length).toBeGreaterThanOrEqual(1);
    expect(openOfficialLinks[0]).toHaveAttribute('target', '_blank');
    expect(openOfficialLinks[0]).toHaveAttribute('rel', expect.stringContaining('noopener'));
    fireEvent.click(openOfficialLinks[0]);

    await waitFor(() => {
      expect(screen.getAllByText('Opened official application page').length).toBeGreaterThanOrEqual(
        1
      );
    });

    // Navigate to Page 5 Student Dashboard
    fireEvent.click(screen.getByRole('button', { name: /Open My Student Dashboard/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Aarav Sharma/i)).toBeInTheDocument();
      expect(screen.getByText(/My Scholarship Tracker/i)).toBeInTheDocument();
    });

    // PM-USP must never show Interview Scheduled or unlock interview alerts/prep
    expect(screen.getByText(/No interview in scheme process/i)).toBeInTheDocument();
    expect(screen.queryByText(/Interview Prep Unlocked/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Interview Prep Co-Pilot/i)).not.toBeInTheDocument();

    // Non-interview self-reported stages progress cleanly
    fireEvent.click(
      screen.getByRole('button', { name: /Record Stage → Document Verification \(Self-Reported\)/i })
    );
    await waitFor(() => {
      expect(
        screen.getAllByText('Document Verification (Self-Reported)').length
      ).toBeGreaterThanOrEqual(1);
    });
    expect(
      screen.queryByRole('button', { name: /Interview Scheduled/i })
    ).not.toBeInTheDocument();

    // Mark Awarded (Self-Reported) and Arm Renewal Reminders are separate
    expect(screen.queryByRole('button', { name: /Arm Renewal Reminders/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark Awarded \(Self-Reported\)/i }));

    await waitFor(() => {
      expect(screen.getAllByText('Awarded (Self-Reported)').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('button', { name: /Arm Renewal Reminders/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/Target Renewal Reminder Date:/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Arm Renewal Reminders/i }));
    await waitFor(() => {
      expect(screen.getByText(/Target Renewal Reminder Date:/i)).toBeInTheDocument();
    });

    // Undo Arm Renewal -> returns to Awarded (Self-Reported) without renewal tracker
    fireEvent.click(screen.getByRole('button', { name: /Undo Arm Renewal/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Target Renewal Reminder Date:/i)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Arm Renewal Reminders/i })).toBeInTheDocument();
    });

    // Undo Mark Awarded -> reverts to Status not confirmed
    fireEvent.click(screen.getByRole('button', { name: /Undo Mark Awarded/i }));
    await waitFor(() => {
      expect(screen.getAllByText('Status not confirmed').length).toBeGreaterThanOrEqual(1);
      expect(screen.getByRole('button', { name: /Mark Awarded \(Self-Reported\)/i })).toBeInTheDocument();
    });
  }, 15000);

  it('supports Demo Quick-Login into Page 5 Dashboard with Interview Co-Pilot, Status Guide, and Renewal Reminder Preview', async () => {
    render(<App />);

    // Click Demo Quick-Login on Page 1
    fireEvent.click(screen.getByRole('button', { name: /Aarav Sharma \(OBC\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Aarav Sharma/i)).toBeInTheDocument();
    });

    // Seeded self-reported statuses visible cleanly: PM-USP is Document Verification (Self-Reported), FFE is Interview Scheduled (Self-Reported)
    expect(
      screen.getAllByText('Document Verification (Self-Reported)').length
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText('Interview Scheduled (Self-Reported)').length
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Awarded (Self-Reported)').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Not Selected (Self-Reported)').length).toBeGreaterThanOrEqual(1);

    // Toggle Button & Status Guide and verify student-friendly explanations
    fireEvent.click(screen.getByRole('button', { name: /Button & Status Guide/i }));
    expect(
      screen.getByText(/Preparing application \/ Ready to apply \/ Opened official application page:/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Arm Renewal Reminders:/i)).toBeInTheDocument();

    // Interview prep alert banner + Clarity MCQs tab unlocked for FFE (interview-enabled)
    expect(screen.getByText(/Interview Prep Unlocked \(Self-Reported\):/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Clarity MCQs/i }));
    await waitFor(() => {
      expect(screen.getByText(/Test factual recall/i)).toBeInTheDocument();
    });

    // Select Awarded row to inspect Renewal Checklist & Reminders
    const openDetailButtons = screen.getAllByRole('button', { name: /Open Detail/i });
    const awardedBtn = openDetailButtons.find((btn) =>
      btn.closest('tr')?.textContent?.includes('Awarded (Self-Reported)')
    );
    expect(awardedBtn).toBeTruthy();
    fireEvent.click(awardedBtn!);

    await waitFor(() => {
      expect(screen.getByText(/Target Renewal Reminder Date:/i)).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole('button', { name: /Preview Next-Year Reminder Stage/i })
    );

    await waitFor(() => {
      expect(screen.getByText(/Upcoming Renewal Reminder/i)).toBeInTheDocument();
    });
  }, 15000);

  it('saves Step 1 progress and restores Step 1 as already completed across a page reload', async () => {
    const firstMount = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Register Now/i }));

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: 'abhay.step1@college.edu.in' },
    });
    fireEvent.change(screen.getByLabelText(/Account Password/i), {
      target: { value: 'StrongPass99' },
    });
    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: 'Abhay Rusia' },
    });
    fireEvent.change(screen.getByLabelText(/Date of Birth/i), {
      target: { value: '2005-04-12' },
    });
    fireEvent.change(screen.getByLabelText(/Phone Number/i), {
      target: { value: '+91 9123337710' },
    });
    fireEvent.change(screen.getByLabelText(/Current City \/ District/i), {
      target: { value: 'Durg' },
    });
    fireEvent.change(screen.getByLabelText(/Current Studying State/i), {
      target: { value: 'Chhattisgarh' },
    });
    fireEvent.change(screen.getByLabelText(/Permanent \/ Home Domicile State/i), {
      target: { value: 'Chhattisgarh' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save Step 1/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Step 1 saved to your account and marked completed/i)
      ).toBeInTheDocument();
    });

    // Simulate full browser reload while staying on /onboarding
    firstMount.unmount();
    render(<App />);

    await waitFor(() => {
      const step1Btn = screen.getByRole('button', { name: /Step 1: Account & Personal/i });
      expect(step1Btn.textContent).toContain('Completed');
      expect(
        screen.getByRole('heading', { name: /2\. Academic Background, Income/i })
      ).toBeInTheDocument();
    });

    // Clicking back to Step 1 confirms saved fields are restored
    fireEvent.click(screen.getByRole('button', { name: /Step 1: Account & Personal/i }));
    expect(screen.getByLabelText(/Full Name/i)).toHaveValue('Abhay Rusia');
    expect(screen.getByLabelText(/Current City \/ District/i)).toHaveValue('Durg');
    expect(screen.getByLabelText(/Permanent \/ Home Domicile State/i)).toHaveValue('Chhattisgarh');
  }, 15000);

  it('renders navbar brand icon, quick-filter chips, scannable eligibility tags, and personalized match badges when logged in', async () => {
    render(<App />);

    // 1. Navbar brand button contains icon + EduBridge text
    const brandBtn = screen.getByRole('button', { name: /EduBridge/i });
    expect(brandBtn.querySelector('svg')).toBeTruthy();

    // 2. Scannable eligibility tags & quick-filter chip bar render on Browse Scholarships
    await waitFor(() => {
      expect(screen.getAllByText('Pan-India').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getAllByText('No Interview').length).toBeGreaterThanOrEqual(1);

    const quickFilterGroup = screen.getByRole('group', { name: /Quick scholarship filters/i });
    expect(quickFilterGroup).toBeInTheDocument();

    // Filter to ₹50k+ schemes
    fireEvent.click(screen.getByRole('button', { name: /Filter to scholarships offering 50,000 INR/i }));
    expect(screen.queryByText(/PM-USP Central Sector Scheme/i)).not.toBeInTheDocument();

    // Reset to All
    fireEvent.click(screen.getByRole('button', { name: /Show all scholarships/i }));
    expect(screen.getByText(/PM-USP Central Sector Scheme/i)).toBeInTheDocument();

    // 3. Log in via Demo Quick-Login, return to Browse Scholarships, verify personalized match badges & Check Fit button
    fireEvent.click(screen.getByRole('button', { name: /Aarav Sharma \(OBC\)/i }));
    await waitFor(() => {
      expect(screen.getByText(/Welcome back, Aarav Sharma/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Browse Scholarships/i }));

    await waitFor(() => {
      expect(screen.getAllByText(/Eligible · \d+% Fit/i).length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByRole('button', { name: /Check Fit in Matches/i }).length).toBeGreaterThanOrEqual(1);
    });

    // Click "Eligible for Me" quick filter chip
    fireEvent.click(screen.getByRole('button', { name: /Filter to scholarships eligible for your profile/i }));
    expect(screen.queryByText('Not Eligible')).not.toBeInTheDocument();
  }, 15000);
});
